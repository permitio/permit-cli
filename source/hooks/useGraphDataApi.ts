import { useCallback, useMemo } from 'react';
import useClient from '#src/hooks/useClient.js';
import type { components } from '#src/lib/api/v1.js';
import { generateGraphData } from '#src/components/GraphDataGenerator.js';

type Instance = components['schemas']['ResourceInstanceDetailedRead'];
type User = components['schemas']['UserRead'];
type GraphInputs = Parameters<typeof generateGraphData>;

interface PageResult<T> {
  data?: { data: T[]; total_count: number } | T[] | undefined;
  error: string | null;
}

const perPage = 100;

async function graphPages<T>(
  request: (page: number) => Promise<PageResult<T>>,
  identify: (row: T) => string,
) {
  const rows: T[] = [];
  const seen = new Set<string>();
  let total: number | undefined;
  for (let page = 1; ; page++) {
    const { data, error } = await request(page);
    if (error || !data) throw new Error(`Failed to fetch graph page ${page}.`);
    const items = Array.isArray(data) ? data : data.data;
    if (!Array.isArray(items)) throw new TypeError(`Invalid graph page ${page}.`);
    if (page > 1 && Array.isArray(data) !== (total === undefined)) {
      throw new Error(`Inconsistent graph page ${page}.`);
    }
    if (!Array.isArray(data)) {
      total ??= data.total_count;
      if (
        !Number.isSafeInteger(total) ||
        total !== data.total_count ||
        rows.length + items.length > total ||
        (items.length === 0 && rows.length < total)
      ) {
        throw new Error(`Inconsistent graph page ${page}.`);
      }
    }
    for (const item of items) {
      const id = identify(item);
      if (!id || seen.has(id)) throw new Error(`Invalid or repeated graph entry on page ${page}.`);
      seen.add(id);
      rows.push(item);
    }
    if (total === undefined ? items.length < perPage : rows.length === total) return rows;
  }
}

function buildGraph(instances: Instance[], users: User[]) {
  const instanceIds = new Map<string, string>();
  const resources = instances.map(({ tenant, resource, key, id }) => {
    const reference = `${resource}:${key}`;
    instanceIds.set(JSON.stringify([tenant, reference]), id);
    return { label: `${tenant} / ${reference}`, value: id, id, id2: reference };
  });

  function instanceId(tenant: string, reference: string) {
    return instanceIds.get(JSON.stringify([tenant, reference])) ?? `${tenant}/${reference}`;
  }

  const relations: GraphInputs[1] = new Map();
  for (const instance of instances) {
    const edges = (instance.relationships ?? []).map(({ subject, object, relation }) => ({
      subjectId: instanceId(instance.tenant, subject),
      objectId: instanceId(instance.tenant, object),
      label: relation.toUpperCase(),
    }));
    relations.set(instance.id, edges);
  }

  const assignments: GraphInputs[2] = [];
  for (const user of users) {
    const identity = { user: user.key, email: user.email ?? '' };
    const before = assignments.length;
    for (const tenant of user.associated_tenants ?? []) {
      for (const grant of tenant.resource_instance_roles ?? []) {
        const reference = `${grant.resource}:${grant.resource_instance}`;
        assignments.push({
          ...identity,
          role: grant.role,
          resourceInstance: instanceId(tenant.tenant, reference),
        });
      }
    }
    if (before === assignments.length) {
      assignments.push({
        ...identity,
        role: 'No Role Assigned',
        resourceInstance: 'No Resource Instance',
      });
    }
  }
  return generateGraphData(resources, relations, assignments);
}

export const useGraphDataApi = () => {
  const { authenticatedApiClient } = useClient();

  const fetchGraphData = useCallback(
    async (projectId: string, environmentId: string) => {
      try {
        const api = authenticatedApiClient();
        const path = { proj_id: projectId, env_id: environmentId };
        const instances = await graphPages<Instance>(
          page =>
            api.GET('/v2/facts/{proj_id}/{env_id}/resource_instances/detailed', path, undefined, {
              page,
              per_page: perPage,
            }),
          instance => instance.id,
        );
        const users = await graphPages<User>(
          page =>
            api.GET('/v2/facts/{proj_id}/{env_id}/users', path, undefined, {
              include_resource_instance_roles: true,
              page,
              per_page: perPage,
            }),
          user => user.key,
        );
        return { data: buildGraph(instances, users), error: null };
      } catch (error) {
        console.error('Error fetching graph data:', error);
        return {
          data: null,
          error: 'Failed to fetch data. Check network or auth token.',
        };
      }
    },
    [authenticatedApiClient],
  );

  return useMemo(() => ({ fetchGraphData }), [fetchGraphData]);
};

export default useGraphDataApi;
