import { useMemo } from 'react';
import { usePermitResourceApi } from '#src/hooks/openapi/usePermitResourceApi.js';
import { usePermitRoleApi } from '#src/hooks/openapi/usePermitRoleApi.js';
import { usePermitRelationApi } from '#src/hooks/openapi/usePermitRelationApi.js';
import { usePermitUrlMappingApi } from '#src/hooks/openapi/usePermitUrlMappingApi.js';

/**
 * Hook to interact with Permit API for OpenAPI spec processing
 */
export const useOpenapiApi = () => {
  const { listResources, createResource, updateResource, createAction } = usePermitResourceApi();
  const { listRoles, getRole, createRole, updateRole, createResourceRole, updateResourceRole } =
    usePermitRoleApi();
  const { getRelationByKey, createRelation, createDerivedRole } = usePermitRelationApi();
  const { deleteUrlMappings, createUrlMappings } = usePermitUrlMappingApi();

  return useMemo(
    () => ({
      // Resource operations
      listResources,
      createResource,
      updateResource,
      createAction,

      // Role operations
      listRoles,
      getRole,
      createRole,
      updateRole,
      createResourceRole,
      updateResourceRole,

      // Relation operations
      getRelationByKey,
      createRelation,
      createDerivedRole,

      // URL mapping operations
      deleteUrlMappings,
      createUrlMappings,
    }),
    [
      // Resource operations
      listResources,
      createResource,
      updateResource,
      createAction,

      // Role operations
      listRoles,
      getRole,
      createRole,
      updateRole,
      createResourceRole,
      updateResourceRole,

      // Relation operations
      getRelationByKey,
      createRelation,
      createDerivedRole,

      // URL mapping operations
      deleteUrlMappings,
      createUrlMappings,
    ],
  );
};
