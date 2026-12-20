import { isDeepStrictEqual } from 'node:util';
import createClient from 'openapi-fetch';
import { getPermitApiUrl } from '#src/config.js';
import type { ApiKeyScope } from '#src/hooks/useApiKeyApi.js';
import type { paths } from '#src/lib/api/v1.js';

type RequestResult<T> = Promise<{ response: Response; data?: T }>;
type PageResult<T> = T[] | { data: T[]; total_count: number };

interface Page {
  page: number;
  per_page: number;
}

async function read<T>(request: RequestResult<T>): Promise<T> {
  const { data, response } = await request;
  if (!response.ok || data === undefined || data === null) {
    throw new Error(`Permit export request failed (HTTP ${response.status}).`);
  }
  return data;
}

async function list<T>(getPage: (query: Page) => RequestResult<PageResult<T>>): Promise<T[]> {
  const items: T[] = [];
  const perPage = 100;
  let total: number | undefined;
  let previous: T[] | undefined;
  for (let page = 1; ; page++) {
    const result = await read(getPage({ page, per_page: perPage }));
    const rows = Array.isArray(result) ? result : result.data;
    if (!Array.isArray(rows)) throw new TypeError('Expected a list in the Permit export response.');
    const count = Array.isArray(result) ? undefined : result.total_count;
    if (
      (!Array.isArray(result) && !Number.isSafeInteger(count)) ||
      (page > 1 && count !== total) ||
      (count !== undefined && items.length + rows.length > count) ||
      (rows.length === 0 && count !== undefined && count > 0)
    ) {
      throw new Error('Incomplete or inconsistent Permit export response. Retry the export.');
    }
    if (previous && isDeepStrictEqual(previous, rows)) {
      throw new Error('Repeated page in Permit export response. Check pagination and retry.');
    }
    previous = rows;
    total = count;
    items.push(...rows);
    if (total === undefined ? rows.length < perPage : items.length === total) return items;
  }
}

/**
 * Bind Terraform export reads to the environment validated by the CLI.
 *
 * @param token Environment API key.
 * @param scope Scope obtained when validating this key.
 * @returns Only the read operations used by the Terraform generators.
 */
export function createExportClient(
  token: string,
  scope: Pick<ApiKeyScope, 'project_id' | 'environment_id'>,
) {
  if (!scope.project_id || !scope.environment_id) {
    throw new Error('Select a project and environment before exporting Terraform.');
  }
  const client = createClient<paths>({
    baseUrl: getPermitApiUrl(),
    headers: { Authorization: `Bearer ${token}` },
  });
  const path = { proj_id: scope.project_id, env_id: scope.environment_id };
  const schema = '/v2/schema/{proj_id}/{env_id}';
  const resources = `${schema}/resources`;
  const roles = `${schema}/roles`;
  const sets = `${schema}/condition_sets`;
  const rules = '/v2/facts/{proj_id}/{env_id}/set_rules';
  return {
    api: {
      resources: {
        list: () => list(query => client.GET(resources, { params: { path, query } })),
        get: (resourceKey: string) =>
          read(
            client.GET(`${resources}/{resource_id}`, {
              params: { path: { ...path, resource_id: resourceKey } },
            }),
          ),
      },
      roles: {
        list: () => list(query => client.GET(roles, { params: { path, query } })),
      },
      actionGroups: {
        list: ({ resourceKey }: { resourceKey: string }) =>
          list(query =>
            client.GET(`${resources}/{resource_id}/action_groups`, {
              params: { path: { ...path, resource_id: resourceKey }, query },
            }),
          ),
      },
      resourceRoles: {
        list: ({ resourceKey }: { resourceKey: string }) =>
          list(query =>
            client.GET(`${resources}/{resource_id}/roles`, {
              params: { path: { ...path, resource_id: resourceKey }, query },
            }),
          ),
      },
      resourceRelations: {
        list: ({ resourceKey }: { resourceKey: string }) =>
          list(query =>
            client.GET(`${resources}/{resource_id}/relations`, {
              params: { path: { ...path, resource_id: resourceKey }, query },
            }),
          ),
      },
      conditionSets: {
        list: () => list(query => client.GET(sets, { params: { path, query } })),
      },
      conditionSetRules: {
        list: () => list(query => client.GET(rules, { params: { path, query } })),
      },
    },
  };
}

export type ExportClient = ReturnType<typeof createExportClient>;
