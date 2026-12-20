import useClient from '#src/hooks/useClient.js';
import { useCallback, useMemo, useState } from 'react';
import type { components } from '#src/lib/api/v1.js';

export type ResourceRead = components['schemas']['ResourceRead'];

export const useResourcesApi = () => {
  const { authenticatedApiClient } = useClient();
  const [status, setStatus] = useState<'idle' | 'processing' | 'done' | 'error'>('idle');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const getResources = useCallback(
    async () => await authenticatedApiClient().GET(`/v2/schema/{proj_id}/{env_id}/resources`),
    [authenticatedApiClient],
  );

  const getExistingResources = useCallback(async () => {
    try {
      const client = authenticatedApiClient();
      let allResources: { key: string }[] = [];
      let page = 1;
      const perPage = 100;
      while (true) {
        const result = await client.GET(
          `/v2/schema/{proj_id}/{env_id}/resources`,
          undefined,
          undefined,
          { page, per_page: perPage },
        );
        const { error } = result;

        if (error) throw new Error(error);
        if (!result.data) {
          setErrorMessage('No resources found');
          break;
        }

        let resources: { key: string }[] = [];
        const raw = result.data;
        if (Array.isArray(raw)) {
          resources = raw;
        } else if (raw && Array.isArray(raw.data)) {
          resources = raw.data;
        } else {
          setErrorMessage('Invalid resource data format');
          break;
        }

        allResources = [...allResources, ...resources];
        if (resources.length < perPage) {
          break;
        }
        page++;
      }
      return new Set(allResources.map(resource => resource.key));
    } catch (error) {
      setErrorMessage((error as Error).message);
      return new Set();
    }
  }, [authenticatedApiClient]);

  const createBulkResources = useCallback(
    async (resources: components['schemas']['ResourceCreate'][]) => {
      setStatus('processing');
      setErrorMessage(null);

      try {
        const client = authenticatedApiClient();
        const existingResourceKeys = await getExistingResources();

        // Separate existing and new resources
        const existingResources = resources.filter(resource =>
          existingResourceKeys.has(resource.key),
        );
        const newResources = resources.filter(resource => !existingResourceKeys.has(resource.key));

        // Create new resources with POST
        for (const resource of newResources) {
          const { error } = await client.POST(
            `/v2/schema/{proj_id}/{env_id}/resources`,
            undefined,
            resource,
          );

          if (error) throw new Error(error);
        }

        // Update existing resources with PATCH
        for (const resource of existingResources) {
          const { key, ...resourceToUpdate } = resource;

          const { error } = await client.PATCH(
            `/v2/schema/{proj_id}/{env_id}/resources/{resource_id}`,
            { resource_id: key },
            resourceToUpdate,
            undefined,
          );
          if (error) throw new Error(error);
        }

        setStatus('done');
      } catch (error) {
        setStatus('error');
        setErrorMessage((error as Error).message);
        throw error;
      }
    },
    [authenticatedApiClient, getExistingResources],
  );

  return useMemo(
    () => ({
      getResources,
      getExistingResources,
      createBulkResources,
      status,
      errorMessage,
    }),
    [getResources, getExistingResources, createBulkResources, status, errorMessage],
  );
};
