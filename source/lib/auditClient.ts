import createClient from 'openapi-fetch';
import { z } from 'zod';
import type { AuditOptions } from '#src/commands/test/run/audit.js';
import type { ApiKeyScope } from '#src/hooks/useApiKeyApi.js';
import type { paths } from '#src/lib/api/v1.js';
import { getPermitApiUrl } from '#src/config.js';
import { readAuditDecision, readPdpDecision } from '#src/lib/auditReplay.js';
import type { Comparison } from '#src/components/test/auditTypes.js';

const pageSize = 100;
const count = z.number().int().nonnegative().optional();
const pageSchema = z.object({
  data: z.array(z.looseObject({ id: z.string().regex(/^[\w-]+$/u) })),
  page_count: count,
  total_count: count,
  pagination_count: count,
});
const logPath = '/v2/pdps/{proj_id}/{env_id}/audit_logs';
const scopeSchema = z.object({
  project_id: z.string().min(1),
  environment_id: z.string().min(1),
});

class AuditError extends Error {
  override name = 'AuditError';
}

/** Only show locally generated diagnostics, since upstream errors can contain credentials. */
export function auditErrorMessage(error: unknown, operation: string): string {
  if (error instanceof AuditError) return error.message;
  if (error instanceof Error && error.name === 'TimeoutError') {
    return `${operation} timed out. Check the endpoint and try again.`;
  }
  return `${operation} failed. Check the endpoint and its response.`;
}

interface Connection {
  sourceKey: string;
  targetKey: string;
  scope?: ApiKeyScope | undefined;
  signal: AbortSignal;
}

/** Bind the audit API and PDP to separate credentials without changing the saved login. */
export async function createAuditClient(options: AuditOptions, connection: Connection) {
  const { sourceKey, targetKey, signal } = connection;
  const timeout = () => AbortSignal.any([signal, AbortSignal.timeout(30_000)]);
  const source = createClient<paths>({
    baseUrl: options.apiUrl ?? getPermitApiUrl(),
    headers: { Authorization: `Bearer ${sourceKey}` },
    redirect: 'error',
  });

  let { scope } = connection;
  if (!scope) {
    const { data, response } = await source.GET('/v2/api-key/scope', { signal: timeout() });
    if (!response.ok) {
      throw new AuditError(`Source API key validation failed (HTTP ${response.status}).`);
    }
    scope = data;
  }
  const parsed = scopeSchema.safeParse(scope);
  if (!parsed.success) throw new AuditError('Provide a source environment API key for audit logs.');
  const path = { proj_id: parsed.data.project_id, env_id: parsed.data.environment_id };

  async function list() {
    const end = Math.floor(Date.now() / 1000);
    const max = options.maxLogs;
    const filters = {
      timestamp_from: end - options.timeFrame * 3600,
      timestamp_to: end,
      per_page: pageSize,
      sort_by: 'timestamp' as const,
      ...(options.sourcePdp && { pdp_id: options.sourcePdp }),
      ...(options.users?.length && { users: options.users }),
      ...(options.resources?.length && { resources: options.resources }),
      ...(options.tenant && { tenant: options.tenant }),
      ...(options.action && { action: options.action }),
      ...(options.decision && { decision: options.decision === 'allow' }),
    };

    const logs: z.infer<typeof pageSchema>['data'] = [];
    const seen = new Set<string>();
    let expectedCount: number | undefined;
    let expectedPages: number | undefined;
    for (let page = 1; ; page++) {
      signal.throwIfAborted();
      const { data, response } = await source.GET(logPath, {
        params: { path, query: { ...filters, page } },
        signal: timeout(),
      });
      if (!response.ok) {
        throw new AuditError(
          `Failed to fetch audit logs on page ${page} (HTTP ${response.status}).`,
        );
      }
      const parsedPage = pageSchema.safeParse(data);
      if (!parsedPage.success) throw new AuditError(`Invalid audit log response on page ${page}.`);
      const { data: rows, page_count: pages, pagination_count, total_count } = parsedPage.data;
      const previous = seen.size;
      for (const row of rows) {
        if (!seen.has(row.id)) {
          seen.add(row.id);
          logs.push(row);
          if (logs.length >= max) return logs;
        }
      }
      // A later page must not silently shrink the comparison window.
      const total = pagination_count ?? total_count;
      if (total !== undefined) expectedCount = Math.max(expectedCount ?? 0, total);
      if (pages !== undefined) expectedPages = Math.max(expectedPages ?? 0, pages);
      let last = rows.length < pageSize;
      if (expectedPages !== undefined) last = page >= expectedPages;
      else if (expectedCount !== undefined) last = logs.length >= expectedCount;
      const complete = expectedCount === undefined || logs.length >= expectedCount;
      const emptyEnd = rows.length === 0 && (page === 1 || expectedPages === undefined);
      if (last && complete && (seen.size > previous || emptyEnd)) return logs;
      if (last || seen.size === previous) {
        throw new AuditError(`Incomplete audit logs on page ${page}. Narrow the time range.`);
      }
    }
  }

  async function compare(
    row: z.infer<typeof pageSchema>['data'][number],
    onCheck: () => void,
  ): Promise<Comparison> {
    const { data, response } = await source.GET(`${logPath}/{log_id}`, {
      params: { path: { ...path, log_id: row.id } },
      signal: timeout(),
    });
    if (!response.ok) {
      throw new AuditError(`Failed to fetch audit details (HTTP ${response.status}).`);
    }
    const recorded = readAuditDecision(row, data);
    if (!recorded) throw new AuditError('Invalid audit record or unsupported decision type.');
    signal.throwIfAborted();
    const { body, original } = recorded;
    onCheck();
    const answer = await fetch(`${options.pdpUrl.replace(/\/+$/u, '')}/allowed`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${targetKey}`, 'Content-Type': 'application/json' },
      redirect: 'error',
      signal: timeout(),
      body: JSON.stringify(body),
    });
    if (!answer.ok) throw new AuditError(`PDP check failed (HTTP ${answer.status}).`);
    const decision = readPdpDecision(await answer.json());
    if (decision === undefined) throw new AuditError('Invalid PDP decision. Expected a Boolean.');
    const { type, key, tenant } = body.resource;
    return {
      id: row.id,
      user: body.user.key,
      action: body.action,
      resource: key ? `${type}:${key}` : type,
      tenant,
      originalDecision: original,
      newDecision: decision,
      matches: decision === original,
    };
  }

  return { list, compare };
}
