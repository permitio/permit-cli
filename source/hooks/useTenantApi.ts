import { useCallback, useMemo } from 'react';
import useClient from '#src/hooks/useClient.js';
import type { components } from '#src/lib/api/v1.js';

export type CreateTenantBody = components['schemas']['TenantCreate'];
export type CreateUserBody = components['schemas']['UserCreate'];

export const useTenantApi = () => {
  const { authenticatedApiClient } = useClient();
  const createTenant = useCallback(
    async (body: CreateTenantBody) =>
      await authenticatedApiClient().POST('/v2/facts/{proj_id}/{env_id}/tenants', undefined, body),
    [authenticatedApiClient],
  );

  return useMemo(
    () => ({
      createTenant,
    }),
    [createTenant],
  );
};
