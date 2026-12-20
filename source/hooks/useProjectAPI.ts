import { useCallback, useMemo } from 'react';
import useClient from '#src/hooks/useClient.js';

export const useProjectAPI = () => {
  const { authenticatedApiClient, unAuthenticatedApiClient } = useClient();
  const getProjects = useCallback(
    async (accessToken?: string, cookie?: string | null) =>
      accessToken || cookie
        ? await unAuthenticatedApiClient(accessToken, cookie).GET('/v2/projects')
        : await authenticatedApiClient().GET('/v2/projects'),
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
