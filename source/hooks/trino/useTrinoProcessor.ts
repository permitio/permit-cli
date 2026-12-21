import { useCallback } from 'react';
import {
  connectToTrino,
  fetchTrinoSchema,
  mapTrinoSchemaToPermitResources,
} from '#src/utils/trinoUtils.js';
import { useResourcesApi } from '#src/hooks/useResourcesApi.js';
import type { PermitResource, TrinoOptions } from '#src/components/env/trino/types.js';

/** Sync a single Trino schema snapshot and return the applied resources for the summary. */
export function useTrinoProcessor() {
  const { createBulkResources, status, errorMessage } = useResourcesApi();

  const processTrinoSchema = useCallback(
    async (options: TrinoOptions): Promise<PermitResource[]> => {
      const client = connectToTrino(options);
      const trinoSchema = await fetchTrinoSchema(client, {
        catalog: options.catalog,
        schema: options.schema,
      });
      const permitResources = mapTrinoSchemaToPermitResources(trinoSchema, {
        createColumnResources: options.createColumnResources,
      });

      await createBulkResources(
        permitResources.map(({ actions, ...rest }) => ({
          ...rest,
          actions: Object.fromEntries(actions.map(action => [action, {}])),
        })),
      );
      return permitResources;
    },
    [createBulkResources],
  );

  return { processTrinoSchema, status, errorMessage };
}
