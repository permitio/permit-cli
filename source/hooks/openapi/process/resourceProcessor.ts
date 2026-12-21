import { HTTP_METHODS, isDuplicateError, sanitizeKey } from '#src/utils/openapiUtils.js';
import type { PathItem } from '#src/utils/openapiUtils.js';
import type { ResourceRead } from '#src/hooks/useResourcesApi.js';
import type { usePermitResourceApi } from '#src/hooks/openapi/usePermitResourceApi.js';

type ResourceApi = Omit<ReturnType<typeof usePermitResourceApi>, 'listResources'>;

function checkWrite(operation: string, result: { error: string | null; response: Response }) {
  if (result.error || !result.response.ok) {
    throw new Error(`Failed to ${operation}: ${result.error || result.response.status}`);
  }
}

/** Finish each resource before creating grants or replacing any proxy mappings. */
export async function processResources(
  paths: Record<string, PathItem>,
  existing: ReadonlyMap<string, ResourceRead>,
  api: ResourceApi,
) {
  const processed = new Map<string, Set<string>>();
  for (const path of Object.values(paths)) {
    const name = path?.['x-permit-resource'];
    if (!name) continue;
    const key = sanitizeKey(name);
    if (!key) throw new Error(`Invalid OpenAPI resource key: ${name}`);
    let actions = processed.get(key);
    if (!actions) {
      const current = existing.get(key);
      if (current) {
        checkWrite(`update resource ${key}`, await api.updateResource(key, name));
      } else {
        checkWrite(`create resource ${key}`, await api.createResource(key, name));
      }
      actions = new Set(Object.keys(current?.actions ?? {}));
      processed.set(key, actions);
    }
    for (const method of HTTP_METHODS) {
      const operation = path[method];
      if (!operation) continue;
      const action = operation['x-permit-action'] || method;
      if (actions.has(action)) continue;
      const result = await api.createAction(key, action, action);
      if (!isDuplicateError(result.error)) checkWrite(`create action ${key}:${action}`, result);
      actions.add(action);
    }
  }
  return new Set([...existing.keys(), ...processed.keys()]);
}
