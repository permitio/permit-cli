import { useCallback } from 'react';
import path from 'node:path';
import SwaggerParser from '@apidevtools/swagger-parser';
import { useOpenapiApi } from '#src/hooks/openapi/useOpenapiApi.js';
import type { ApiResponse, OpenApiDocument } from '#src/utils/openapiUtils.js';
import {
  collectRoles,
  createMappings,
  generateUrlMappings,
  processDerivedRoles,
  processRelations,
  processResources,
} from '#src/hooks/openapi/process/openapiProcessorExports.js';
import type {
  ActionResponse,
  DerivedRoleRequest,
  DerivedRoleResponse,
  ProcessorContext,
  ProcessorProps,
  RelationRequest,
  RelationResponse,
  ResourceResponse,
  UrlMappingRequest,
  UrlMappingResponse,
} from '#src/hooks/openapi/process/openapiProcessorExports.js';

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
    deleteUrlMappings,
    createUrlMappings,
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

      // Get the base URL from the servers section if available
      const baseUrl =
        parsedSpec.servers && parsedSpec.servers.length > 0 && parsedSpec.servers[0] !== undefined
          ? parsedSpec.servers[0].url
          : '';

      // Create context for processing
      const context: ProcessorContext = {
        resources: new Set<string>(),
        actions: new Map<string, Set<string>>(),
        relations: new Map<string, string>(),
        mappings: [],
        errors: [],
        warnings: [],
        existingResources: [],
        baseUrl,
      };

      const { tenantRoles, resourceRoles } = collectRoles(parsedSpec.paths ?? {});
      const existingRoles = await getExistingRoles();
      const { data, error, response } = await listResources();
      const resources = Array.isArray(data) ? data : data?.data;
      if (error || !response.ok || !Array.isArray(resources)) {
        throw new Error(`Failed to read resources: ${error || response.status}`);
      }
      context.existingResources = resources;

      setProgress('Processing OpenAPI extensions...');
      await processResources(
        context,
        parsedSpec.paths || {},
        createResource as (key: string, name: string) => Promise<ApiResponse<ResourceResponse>>,
        updateResource as (key: string, name: string) => Promise<ApiResponse<ResourceResponse>>,
        createAction as (
          resource: string,
          action: string,
          description: string,
        ) => Promise<ApiResponse<ActionResponse>>,
      );

      setProgress('Creating roles and permissions...');
      await createBulkRoles(tenantRoles, existingRoles);

      setProgress('Creating relations between resources...');
      await processRelations(
        context,
        parsedSpec.paths || {},
        createResource as (key: string, name: string) => Promise<ApiResponse<ResourceResponse>>,
        createRelation as (relationData: RelationRequest) => Promise<ApiResponse<RelationResponse>>,
        setProgress,
      );

      setProgress('Creating role derivations and resource-specific roles...');
      for (const role of resourceRoles) {
        await applyResourceRole(role.resource, role.key, role.name, role.actions);
      }

      await processDerivedRoles(
        parsedSpec.paths || {},
        createDerivedRole as (
          derivedRoleData: DerivedRoleRequest,
        ) => Promise<ApiResponse<DerivedRoleResponse>>,
      );

      generateUrlMappings(context, parsedSpec.paths || {});

      setProgress('Creating URL mappings...');
      await createMappings(
        context,
        ((source: string) => deleteUrlMappings(source)) as unknown as (
          source: string,
        ) => Promise<ApiResponse<Record<string, unknown>>>,
        ((mappings: UrlMappingRequest[], authType: string, tokenHeader: string) => {
          // Define allowed HTTP methods type
          type HttpMethod = 'get' | 'put' | 'post' | 'delete' | 'options' | 'head' | 'patch';

          // Use type from components schema with proper constraints
          interface MappingRuleWithHeaders {
            url: string;
            http_method: HttpMethod;
            resource: string;
            headers: Record<string, string>;
            action?: string;
            url_type?: 'regex';
          }

          // Convert the UrlMappingRequest[] to MappingRule[]
          const adaptedMappings = mappings.map(mapping => {
            // Normalize http_method to ensure it matches the allowed values
            const httpMethod = mapping.http_method.toLowerCase() as HttpMethod;

            // Validate http_method is one of the allowed values
            if (
              !['get', 'put', 'post', 'delete', 'options', 'head', 'patch'].includes(httpMethod)
            ) {
              throw new Error(
                `Invalid HTTP method: ${mapping.http_method}. Must be one of: get, put, post, delete, options, head, patch`,
              );
            }

            // Create properly typed object
            const result: MappingRuleWithHeaders = {
              url: mapping.url,
              http_method: httpMethod,
              resource: mapping.resource,
              headers: {}, // Empty headers object as required by API
            };

            // Add optional properties if they exist
            if (mapping.action) result.action = mapping.action;

            if ('urlType' in mapping && mapping.urlType === 'regex') {
              result.url_type = 'regex';
            }

            return result;
          });

          return createUrlMappings(adaptedMappings, authType, tokenHeader);
        }) as unknown as (
          mappings: UrlMappingRequest[],
          authType: string,
          tokenHeader: string,
        ) => Promise<ApiResponse<UrlMappingResponse[]>>,
      );

      // Check if there were any errors
      if (context.errors.length > 0) {
        setError(
          `Completed with ${context.errors.length} errors. Last error: ${context.errors.at(-1)}`,
        );
        setStatus('error');
      } else {
        setStatus('success');
      }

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
    createUrlMappings,
    deleteUrlMappings,
    getExistingRoles,
    listResources,
    updateResource,
  ]);

  return { processSpec };
};
