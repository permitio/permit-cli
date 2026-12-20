import { useCallback } from 'react';
import useClient from '#src/hooks/useClient.js';

const rolesPath = '/v2/schema/{proj_id}/{env_id}/resources/{resource_id}/roles';

/** Add grants without replacing a resource role's groups, inheritance or other permissions. */
export const usePermitRoleApi = () => {
  const { authenticatedApiClient } = useClient();

  const applyResourceRole = useCallback(
    async (resource: string, key: string, name: string, actions: ReadonlySet<string>) => {
      const client = authenticatedApiClient();
      const params = { resource_id: resource, role_id: key };
      const role = await client.GET(`${rolesPath}/{role_id}`, params);
      if (role.response.status === 404) {
        const created = await client.POST(
          rolesPath,
          { resource_id: resource },
          {
            key,
            name,
            description: `Role created from OpenAPI spec for ${resource}`,
            permissions: [...actions],
          },
        );
        if (created.response.ok) return;
        if (created.response.status !== 409) {
          const reason = created.error || created.response.status;
          throw new Error(`Failed to create role ${resource}:${key}: ${reason}`);
        }
      } else if (role.error || !role.response.ok || role.data?.key !== key) {
        const reason = role.error || (role.response.ok ? 'invalid role' : role.response.status);
        throw new Error(`Failed to read role ${resource}:${key}: ${reason}`);
      }
      const granted = new Set(role.data?.permissions);
      const permissions = [...actions].filter(action => !granted.has(action));
      if (permissions.length === 0) return;
      const { error, response } = await client.POST(`${rolesPath}/{role_id}/permissions`, params, {
        permissions,
      });
      if (error || !response.ok) {
        throw new Error(
          `Failed to grant permissions to ${resource}:${key}: ${error || response.status}`,
        );
      }
    },
    [authenticatedApiClient],
  );

  return { applyResourceRole };
};
