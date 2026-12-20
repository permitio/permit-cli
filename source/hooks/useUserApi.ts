import { useCallback, useMemo } from 'react';
import useClient from '#src/hooks/useClient.js';
import type { components } from '#src/lib/api/v1.js';

export type CreateUserBody = components['schemas']['UserCreate'];

export const useUserApi = () => {
  const { authenticatedApiClient } = useClient();

  const createUser = useCallback(
    async (body: CreateUserBody) =>
      await authenticatedApiClient().POST('/v2/facts/{proj_id}/{env_id}/users', undefined, body),
    [authenticatedApiClient],
  );
  return useMemo(
    () => ({
      createUser,
    }),
    [createUser],
  );
};
