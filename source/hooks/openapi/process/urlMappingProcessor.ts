import { HTTP_METHODS, sanitizeKey } from '#src/utils/openapiUtils.js';
import type { PathItem } from '#src/utils/openapiUtils.js';
import type { components } from '#src/lib/api/v1.js';

/** Build only mappings for paths that declare a Permit resource. */
export function generateUrlMappings(paths: Record<string, PathItem>, baseUrl: string) {
  const rules: components['schemas']['MappingRule'][] = [];
  for (const [url, path] of Object.entries(paths)) {
    if (!path?.['x-permit-resource']) continue;
    const resource = sanitizeKey(path['x-permit-resource']);
    for (const method of HTTP_METHODS) {
      const operation = path[method];
      if (!operation) continue;
      rules.push({
        url: baseUrl.replace(/\/$/u, '') + url,
        http_method: method,
        resource,
        action: operation['x-permit-action'] || method,
        headers: {},
      });
    }
  }
  return rules;
}
