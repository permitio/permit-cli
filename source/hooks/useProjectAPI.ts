import { useCallback, useMemo } from 'react';
import useClient from '#src/hooks/useClient.js';

export const useProjectAPI = () => {
  const { authenticatedApiClient, unAuthenticatedApiClient } = useClient();
  const getProjects = useCallback(
    async (
      accessToken?: string,
      cookie?: string | null,
      page?: { page: number; per_page: number },
    ) => {
      const client =
        accessToken || cookie
          ? unAuthenticatedApiClient(accessToken, cookie)
          : authenticatedApiClient();
      return await client.GET('/v2/projects', undefined, undefined, page);
    },
    [authenticatedApiClient, unAuthenticatedApiClient],
  );

  const getProject = useCallback(
    async (proj_id: string) =>
      await authenticatedApiClient().GET('/v2/projects/{proj_id}', {
        proj_id,
      }),
    [authenticatedApiClient],
  );

  return useMemo(
    () => ({
      getProjects,
      getProject,
    }),
    [getProjects, getProject],
  );
};
