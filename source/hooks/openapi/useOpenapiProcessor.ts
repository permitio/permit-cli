import { useCallback } from 'react';
import path from 'node:path';
import SwaggerParser from '@apidevtools/swagger-parser';
import { useOpenapiApi } from '#src/hooks/openapi/useOpenapiApi.js';
import type { OpenApiDocument } from '#src/utils/openapiUtils.js';
import {
  collectRoles,
  generateUrlMappings,
  processDerivedRoles,
  processRelations,
  processResources,
} from '#src/hooks/openapi/process/openapiProcessorExports.js';
import type { ProcessorProps } from '#src/hooks/openapi/process/openapiConstants.js';

/**
 * Hook that contains the OpenAPI processing logic
 */
export const useOpenapiProcessor = ({
  inputPath,
  setProgress,
  setStatus,
  setError,
  setProcessingDone,
}: ProcessorProps) => {
  // Import all API hooks through the main API hook
  const {
    listResources,
    createResource,
    updateResource,
    createAction,
    getExistingRoles,
    createBulkRoles,
    applyResourceRole,
    createRelation,
    createDerivedRole,
    applyUrlMappings,
  } = useOpenapiApi();

  // Process the OpenAPI spec file
  const processSpec = useCallback(async () => {
    try {
      // Normalize the path
      const normalizedPath = inputPath.startsWith('http')
        ? inputPath
        : path.resolve(process.cwd(), inputPath);

      setProgress('Loading and validating OpenAPI spec...');

      // Use swagger-parser to parse and validate the spec
      let parsedSpec: OpenApiDocument;
      try {
        // Parse and validate the OpenAPI spec
        parsedSpec = (await SwaggerParser.validate(normalizedPath)) as OpenApiDocument;
      } catch (parseError) {
        throw new Error(
          `Failed to parse or validate OpenAPI spec: ${parseError instanceof Error ? parseError.message : String(parseError)}`,
          { cause: parseError },
        );
      }

      const paths = parsedSpec.paths ?? {};
      const { tenantRoles, resourceRoles } = collectRoles(paths);
      const mappings = generateUrlMappings(paths, parsedSpec.servers?.[0]?.url ?? '');
      const existingRoles = await getExistingRoles();
      const existingResources = await listResources();

      setProgress('Processing OpenAPI extensions...');
      const resources = await processResources(paths, existingResources, {
        createResource,
        updateResource,
        createAction,
      });

      setProgress('Creating roles and permissions...');
      await createBulkRoles(tenantRoles, existingRoles);

      setProgress('Creating relations between resources...');
      await processRelations(resources, paths, createResource, createRelation, setProgress);

      setProgress('Creating role derivations and resource-specific roles...');
      for (const role of resourceRoles) {
        await applyResourceRole(role.resource, role.key, role.name, role.actions);
      }
      await processDerivedRoles(paths, createDerivedRole);

      if (mappings.length > 0) {
        setProgress('Applying URL mappings...');
        await applyUrlMappings(mappings);
      }
      setStatus('success');
      setProcessingDone(true);
    } catch (error) {
      setError(error instanceof Error ? error.message : String(error));
      setStatus('error');
      setProcessingDone(true);
    }
  }, [
    inputPath,
    setProgress,
    setError,
    setStatus,
    setProcessingDone,
    createAction,
    createDerivedRole,
    createRelation,
    createResource,
    createBulkRoles,
    applyResourceRole,
    applyUrlMappings,
    getExistingRoles,
    listResources,
    updateResource,
  ]);

  return { processSpec };
};
