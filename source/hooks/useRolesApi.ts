import { useCallback, useMemo, useState } from 'react';
import useClient from '#src/hooks/useClient.js';
import type { components } from '#src/lib/api/v1.js';

export type RoleRead = components['schemas']['RoleRead'];
export type RoleAssignmentCreate = components['schemas']['RoleAssignmentCreate'];

const rolesPath = '/v2/schema/{proj_id}/{env_id}/roles';
const pageSize = 100;

export const useRolesApi = () => {
  const { authenticatedApiClient } = useClient();
  const [status, setStatus] = useState<'idle' | 'processing' | 'done' | 'error'>('idle');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const getRoles = useCallback(
    async () => await authenticatedApiClient().GET(rolesPath),
    [authenticatedApiClient],
  );

  const assignRoles = useCallback(
    async (body: RoleAssignmentCreate[]) =>
      await authenticatedApiClient().POST(
        '/v2/facts/{proj_id}/{env_id}/role_assignments/bulk',
        undefined,
        body,
      ),
    [authenticatedApiClient],
  );

  const getExistingRoles = useCallback(async () => {
    const client = authenticatedApiClient();
    const keys = new Set<string>();
    for (let page = 1; ; page++) {
      const { data, error, response } = await client.GET(rolesPath, undefined, undefined, {
        page,
        per_page: pageSize,
      });
      if (error || !response.ok) {
        throw new Error(`Failed to read roles on page ${page}: ${error || response.status}`);
      }
      const entries = Array.isArray(data) ? data : data?.data;
      if (
        !Array.isArray(entries) ||
        entries.some(role => !role?.key || typeof role.key !== 'string')
      ) {
        throw new Error(`Invalid roles response on page ${page}`);
      }
      const before = keys.size;
      for (const role of entries) keys.add(role.key);
      const more = Array.isArray(data)
        ? entries.length === pageSize
        : page < (data?.page_count ?? 0) || keys.size < (data?.total_count ?? 0);
      if (!more) return keys;
      if (keys.size === before) throw new Error(`Incomplete roles response on page ${page}`);
    }
  }, [authenticatedApiClient]);

  const createBulkRoles = useCallback(
    async (roles: components['schemas']['RoleCreate'][], knownRoles?: ReadonlySet<string>) => {
      setStatus('processing');
      setErrorMessage(null);

      try {
        const client = authenticatedApiClient();
        const existing = new Set(knownRoles ?? (await getExistingRoles()));
        for (const role of roles) {
          const { key } = role;
          const permissions = [...new Set(role.permissions)];
          let needsGrant = existing.has(key);
          if (!needsGrant) {
            const result = await client.POST(rolesPath, undefined, { ...role, permissions });
            if (!result.response.ok && result.response.status !== 409) {
              throw new Error(
                `Failed to create role ${key}: ${result.error || result.response.status}`,
              );
            }
            needsGrant = result.response.status === 409;
            existing.add(key);
          }
          if (needsGrant && permissions.length > 0) {
            const { error, response } = await client.POST(
              `${rolesPath}/{role_id}/permissions`,
              { role_id: key },
              { permissions },
            );
            if (error || !response.ok) {
              throw new Error(
                `Failed to grant permissions to role ${key}: ${error || response.status}`,
              );
            }
          }
        }
        setStatus('done');
      } catch (error) {
        setStatus('error');
        setErrorMessage(error instanceof Error ? error.message : String(error));
        throw error;
      }
    },
    [authenticatedApiClient, getExistingRoles],
  );

  return useMemo(
    () => ({
      getRoles,
      assignRoles,
      getExistingRoles,
      createBulkRoles,
      status,
      errorMessage,
    }),
    [getRoles, assignRoles, getExistingRoles, createBulkRoles, status, errorMessage],
  );
};
