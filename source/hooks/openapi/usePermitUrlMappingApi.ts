import { useCallback } from 'react';
import useClient from '#src/hooks/useClient.js';
import type { components } from '#src/lib/api/v1.js';

type Mapping = components['schemas']['MappingRule'];
type Update = components['schemas']['ProxyConfigUpdate'];
const proxyName = 'OpenAPI Generated Mappings';
const configs = '/v2/facts/{proj_id}/{env_id}/proxy_configs';
const params = { proxy_config_id: 'openapi' };
const item = `${configs}/{proxy_config_id}` as const;

function mappingOrigin({ url, url_type }: Mapping): string {
  if (url_type === 'regex' || /[\\\r\n\t]/u.test(url) || url.startsWith('//')) {
    throw new Error('Cannot verify the proxy destination. Check the URL mappings in Permit.');
  }
  if (url.startsWith('/')) return '';
  const destination = URL.parse(url);
  if (
    !destination ||
    !['https:', 'http:'].includes(destination.protocol) ||
    destination.username ||
    destination.password
  ) {
    throw new Error('Use an HTTP(S) origin without credentials or a root-relative path.');
  }
  return destination.origin;
}

/** Replace generated rules without deleting a working proxy or resetting its credentials. */
export const usePermitUrlMappingApi = () => {
  const { authenticatedApiClient } = useClient();

  const applyUrlMappings = useCallback(
    async (rules: Mapping[]) => {
      const client = authenticatedApiClient();
      const origins = rules.map(rule => mappingOrigin(rule));
      const current = await client.GET(item, params);
      if (current.response.status === 404) {
        const { error, response } = await client.POST(configs, undefined, {
          key: params.proxy_config_id,
          name: proxyName,
          mapping_rules: rules,
          auth_mechanism: 'Headers',
          secret: {},
        });
        if (error || !response.ok) {
          throw new Error(`Failed to create OpenAPI mappings: ${error || response.status}`);
        }
        return;
      }
      const { data } = current;
      if (
        current.error ||
        !current.response.ok ||
        data?.key !== params.proxy_config_id ||
        !Array.isArray(data.mapping_rules)
      ) {
        throw new Error(`Failed to read OpenAPI mappings (HTTP ${current.response.status}).`);
      }
      if (data.name !== proxyName) {
        throw new Error('The openapi key belongs to a different proxy. Check its configuration.');
      }
      const allowedOrigins = new Set(data.mapping_rules.map(rule => mappingOrigin(rule)));
      if (origins.some(origin => !allowedOrigins.has(origin))) {
        throw new Error(
          'New proxy origin. Review the destination and credentials in Permit first.',
        );
      }
      // PATCH merges by method and URL. Remove obsolete rules in the same request.
      const identity = (rule: Mapping) => `${rule.http_method} ${rule.url}`;
      const next = new Set(rules.map(rule => identity(rule)));
      const stale = data.mapping_rules
        .filter(rule => !next.has(identity(rule)))
        .map(rule => ({ ...rule, should_delete: true }));
      // Omit auth_mechanism. Including its generated default would also require a new secret.
      const update = { mapping_rules: [...stale, ...rules] } as Update;
      const { error, response } = await client.PATCH(item, params, update);
      if (error || !response.ok) {
        throw new Error(`Failed to update OpenAPI mappings: ${error || response.status}`);
      }
    },
    [authenticatedApiClient],
  );

  return { applyUrlMappings };
};
