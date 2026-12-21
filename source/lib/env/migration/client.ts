import { setTimeout as delay } from 'node:timers/promises';
import { isDeepStrictEqual } from 'node:util';
import { z } from 'zod';
import { getApiUrl } from '#src/config.js';
import type { Fact } from '#src/lib/env/migration/facts.js';

const PAGE_SIZE = 100;
const pageSchema = z.object({ data: z.array(z.unknown()), total_count: z.int().nonnegative() });

function segment(key: string): string {
  if (!key || key === '.' || key === '..') throw new Error('Invalid Permit API path segment.');
  return encodeURIComponent(key);
}

async function request(url: URL, token: string, init: RequestInit): Promise<Response> {
  for (let attempt = 0; ; attempt++) {
    let response: Response;
    try {
      response = await fetch(url, {
        ...init,
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        redirect: 'error',
        signal: AbortSignal.timeout(30_000),
      });
    } catch {
      throw new Error('Permit request failed. Check connectivity and retry.');
    }
    if (response.ok) return response;
    await response.body?.cancel();
    // Only retry a rejected request. A lost response may mean a write already succeeded.
    const seconds = Number(response.headers.get('retry-after') ?? 2 ** attempt);
    if (
      response.status !== 429 ||
      attempt >= 2 ||
      !Number.isFinite(seconds) ||
      seconds < 0 ||
      seconds > 30
    ) {
      throw new Error(`Permit returned HTTP ${response.status}. Check access and try again.`);
    }
    await delay(seconds * 1000);
  }
}

/** Bind all migration reads and writes to a single project environment. */
export function migrationClient(token: string, projectId: string, environmentId: string) {
  const base = getApiUrl();
  const scope = `${segment(projectId)}/${segment(environmentId)}`;
  const scopedRows = z.array(
    z.object({
      project_id: z.literal(projectId).optional(),
      environment_id: z.literal(environmentId).optional(),
      proj_id: z.literal(projectId).optional(),
      env_id: z.literal(environmentId).optional(),
    }),
  );
  async function list<T>(endpoint: string, item: z.ZodType<T>, area = 'facts'): Promise<T[]> {
    const url = new URL(`${base}${area}/${scope}/${endpoint}`);
    url.searchParams.set('per_page', String(PAGE_SIZE));
    if (endpoint !== 'users') url.searchParams.set('include_total_count', 'true');
    const items: T[] = [];
    const rows = z.array(item);
    let total: number | undefined;
    for (let page = 1; ; page++) {
      url.searchParams.set('page', String(page));
      const context = `${endpoint} in ${environmentId}, page ${page}`;
      let result: unknown;
      try {
        const response = await request(url, token, { method: 'GET' });
        result = await response.json();
      } catch (error) {
        const detail = error instanceof SyntaxError ? 'Invalid JSON.' : String(error);
        throw new Error(`Cannot read ${context}. ${detail}`, { cause: error });
      }
      const envelope = Array.isArray(result) ? undefined : pageSchema.safeParse(result);
      if (envelope?.error || (page > 1 && envelope?.data?.total_count !== total)) {
        throw new Error(`Invalid or changing page count for ${context}. Retry the migration.`);
      }
      total = envelope?.data?.total_count;
      const data = envelope?.data?.data ?? result;
      if (!scopedRows.safeParse(data).success) {
        throw new Error(`Invalid record scope while reading ${context}. Verify the environment.`);
      }
      const parsed = rows.safeParse(data);
      if (!parsed.success) throw new Error(`Invalid record while reading ${context}.`);
      const count = parsed.data.length;
      if (
        total === undefined &&
        count === PAGE_SIZE &&
        page > 1 &&
        isDeepStrictEqual(parsed.data, items.slice(-PAGE_SIZE))
      ) {
        throw new Error(`Repeated page for ${context}. Check pagination and retry.`);
      }
      items.push(...parsed.data);
      if (total === undefined ? count < PAGE_SIZE : items.length === total) return items;
      if (count === 0 || (total !== undefined && items.length > total)) {
        throw new Error(`Incomplete or inconsistent results for ${context}.`);
      }
    }
  }

  async function write(fact: Fact, method: 'POST' | 'PATCH') {
    const url = new URL(`${base}facts/${scope}/${fact.endpoint}`);
    const patch = method === 'PATCH';
    if (patch) url.pathname += `/${segment(fact.identifier)}`;
    const body: Record<string, unknown> = { ...fact.body };
    if (patch) {
      delete body['key'];
      delete body['resource'];
      delete body['tenant'];
    }
    const response = await request(url, token, { method, body: JSON.stringify(body) });
    // Permit may return an unchanged existing record with 200 if it appeared after preflight.
    if (!patch && response.status === 200 && 'key' in body) {
      let result: unknown;
      try {
        result = await response.json();
      } catch {
        throw new Error('Permit returned invalid JSON. Verify the target and retry.');
      }
      const returned = z.record(z.string(), z.unknown()).safeParse(result);
      if (
        !returned.success ||
        Object.entries(body).some(([key, value]) => !isDeepStrictEqual(returned.data[key], value))
      ) {
        throw new Error(
          'The target differs from the requested record. Check for concurrent edits.',
        );
      }
    } else {
      await response.body?.cancel();
    }
  }

  return { list, write };
}

export type MigrationClient = ReturnType<typeof migrationClient>;
