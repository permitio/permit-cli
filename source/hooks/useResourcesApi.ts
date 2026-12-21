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
      const allResources = new Map<string, ResourceRead>();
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

        if (error || result.response?.ok === false) {
          throw new Error(error || `Failed to read resources on page ${page}`);
        }
        const { data } = result;
        const resources = Array.isArray(data) ? data : data?.data;
        if (!Array.isArray(resources) || resources.some(resource => !resource?.key)) {
          throw new Error('Invalid resource data format');
        }
        const before = allResources.size;
        for (const resource of resources) allResources.set(resource.key, resource);
        const more = Array.isArray(data)
          ? resources.length === perPage
          : page < (data?.page_count ?? 0) || allResources.size < (data?.total_count ?? 0);
        if (!more) break;
        if (allResources.size === before) {
          throw new Error(`Incomplete resource list on page ${page}`);
        }
        page++;
      }
      return allResources;
    } catch (error) {
      setErrorMessage((error as Error).message);
      throw error;
    }
  }, [authenticatedApiClient]);

  const createBulkResources = useCallback(
    async (
      resources: components['schemas']['ResourceCreate'][],
      mode: 'add' | 'replace' = 'replace',
    ) => {
      setStatus('processing');
      setErrorMessage(null);

      try {
        const client = authenticatedApiClient();
        const existing = await getExistingResources();

        // Separate existing and new resources
        const existingResources = resources.filter(resource => existing.has(resource.key));
        const newResources = resources.filter(resource => !existing.has(resource.key));

        // Create new resources with POST
        for (const resource of newResources) {
          const { error, response } = await client.POST(
            `/v2/schema/{proj_id}/{env_id}/resources`,
            undefined,
            resource,
          );

          if (error || response?.ok === false) {
            throw new Error(
              error || `Failed to create resource ${resource.key}: HTTP ${response.status}`,
            );
          }
        }

        // Update existing resources with PATCH
        for (const resource of existingResources) {
          const { key, actions, ...metadata } = resource;

          const { error, response } = await client.PATCH(
            `/v2/schema/{proj_id}/{env_id}/resources/{resource_id}`,
            { resource_id: key },
            mode === 'add' ? metadata : { ...metadata, actions },
            undefined,
          );
          if (error || response?.ok === false) {
            throw new Error(error || `Failed to update resource ${key}: HTTP ${response.status}`);
          }
          if (mode === 'add') {
            const current = existing.get(key);
            const missing = Object.entries(actions).filter(
              ([action]) => !Object.hasOwn(current?.actions ?? {}, action),
            );
            for (const [action, fields] of missing) {
              const result = await client.POST(
                '/v2/schema/{proj_id}/{env_id}/resources/{resource_id}/actions',
                { resource_id: key },
                { ...fields, key: action, name: fields.name || action },
              );
              if (result.error || !result.response.ok) {
                const reason = result.error || result.response.status;
                throw new Error(`Failed to add action ${key}:${action}: ${reason}`);
              }
            }
          }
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
