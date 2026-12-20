import { HTTP_METHODS, sanitizeKey } from '#src/utils/openapiUtils.js';
import { PERMIT_EXTENSIONS } from '#src/hooks/openapi/process/openapiConstants.js';
import type { PathItem } from '#src/utils/openapiUtils.js';

function capitalize(value: string): string {
  return value.charAt(0).toUpperCase() + value.slice(1);
}

/** Collect each scope independently so equal tenant and resource role keys never collide. */
export function collectRoles(paths: Record<string, PathItem>) {
  const tenant = new Map<string, Set<string>>();
  const scoped = new Map<
    string,
    {
      resource: string;
      key: string;
      name: string;
      actions: Set<string>;
    }
  >();

  for (const path of Object.values(paths)) {
    const name = path?.[PERMIT_EXTENSIONS.RESOURCE] ?? '';
    const resource = sanitizeKey(name);
    for (const method of HTTP_METHODS) {
      const operation = path?.[method];
      if (!operation) continue;
      const action = operation[PERMIT_EXTENSIONS.ACTION] || method;
      const roles = operation[PERMIT_EXTENSIONS.ROLE];
      for (const key of Array.isArray(roles) ? roles : [roles]) {
        if (!key || typeof key !== 'string') continue;
        const grants = tenant.get(key) ?? new Set<string>();
        if (resource) grants.add(`${resource}:${action}`);
        tenant.set(key, grants);
      }
      const key = operation[PERMIT_EXTENSIONS.RESOURCE_ROLE];
      if (!resource || !key || typeof key !== 'string') continue;
      const scopedKey = `${resource}:${key}`;
      const role = scoped.get(scopedKey) ?? {
        resource,
        key,
        name: `${capitalize(name)}#${capitalize(key)}`,
        actions: new Set<string>(),
      };
      role.actions.add(action);
      scoped.set(scopedKey, role);
    }
  }

  return {
    tenantRoles: Array.from(tenant, ([key, grants]) => ({
      key,
      name: capitalize(key),
      description: 'Role created from OpenAPI spec',
      permissions: [...grants],
    })),
    resourceRoles: [...scoped.values()],
  };
}
