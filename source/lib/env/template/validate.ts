import { isDeepStrictEqual } from 'node:util';
import type { components } from '#src/lib/api/v1.js';
import type { Template } from '#src/lib/env/template/definitions.js';

type Schema = components['schemas'];

/** Reject dangling permission or grant references before sending any requests. */
export function validateTemplate(template: Template) {
  const resources = new Map(template.resources.map(item => [item.key, item]));
  const roles = new Set(template.roles.map(role => role.key));
  const scoped = new Set(template.resourceRoles.map(role => `${role.resource}:${role.key}`));
  const sets = new Map(template.sets.map(set => [set.key, set]));
  const permissions = new Set<string>();
  for (const resource of template.resources) {
    for (const action of Object.keys(resource.actions)) {
      permissions.add(`${resource.key}:${action}`);
    }
  }
  for (const role of [...template.roles, ...template.resourceRoles]) {
    const resource = 'resource' in role ? role.resource : undefined;
    if (typeof resource === 'string' && !resources.has(resource)) {
      throw new Error(`Missing resource for role "${role.key}".`);
    }
    for (const action of role.permissions ?? []) {
      const permission = resource ? `${resource}:${action}` : action;
      if (!permissions.has(permission)) throw new Error(`Missing permission "${permission}".`);
    }
  }
  for (const relation of template.relations) {
    if (!resources.has(relation.resource) || !resources.has(relation.subject_resource)) {
      throw new Error(`Missing resource for relation "${relation.key}".`);
    }
  }
  for (const grant of template.derivations) {
    const relation = template.relations.find(
      item => item.resource === grant.resource && item.key === grant.linked_by_relation,
    );
    if (
      relation?.subject_resource !== grant.on_resource ||
      !scoped.has(`${grant.on_resource}:${grant.role}`) ||
      !scoped.has(`${grant.resource}:${grant.to_role}`)
    ) {
      throw new Error(`Missing dependency for role derivation "${grant.to_role}".`);
    }
  }
  for (const set of template.sets) {
    if (set.type === 'resourceset' && (!set.resource || !resources.has(set.resource))) {
      throw new Error(`Missing resource for condition set "${set.key}".`);
    }
  }
  for (const rule of template.rules) {
    const subject = rule.is_role
      ? roles.has(rule.user_set)
      : sets.get(rule.user_set)?.type === 'userset';
    const target = rule.is_resource ? rule.resource_set : sets.get(rule.resource_set)?.resource;
    if (!subject || !permissions.has(rule.permission) || target !== rule.permission.split(':')[0]) {
      throw new Error(`Invalid condition set rule for "${rule.permission}".`);
    }
  }
  const [first] = template.resources;
  const [action] = Object.keys(first?.actions ?? {});
  if (!first || !action) throw new Error('The template needs a resource and an action.');
  return { resource: first.key, action };
}

export function requireMatch(label: string, compatible: boolean) {
  if (!compatible) {
    throw new Error(
      `Existing ${label} conflicts with the template. Resolve it or use a new environment.`,
    );
  }
}

export function checkResource(wanted: Schema['ResourceCreate'], found: Schema['ResourceRead']) {
  const label = `resource "${wanted.key}"`;
  requireMatch(
    label,
    typeof found.id === 'string' && found.id.length > 0 && found.name === wanted.name,
  );
  requireMatch(
    label,
    isDeepStrictEqual(
      Object.keys(found.actions ?? {}).toSorted(),
      Object.keys(wanted.actions).toSorted(),
    ),
  );
  for (const [key, attribute] of Object.entries(wanted.attributes ?? {})) {
    requireMatch(
      `attribute "${wanted.key}.${key}"`,
      found.attributes?.[key]?.type === attribute.type,
    );
  }
}

export function checkRole(
  label: string,
  wanted: Schema['RoleCreate'],
  found: Schema['RoleRead'] | Schema['ResourceRoleRead'],
) {
  requireMatch(
    label,
    found.name === wanted.name &&
      isDeepStrictEqual((found.extends ?? []).toSorted(), (wanted.extends ?? []).toSorted()) &&
      isDeepStrictEqual(
        (found.permissions ?? []).toSorted(),
        (wanted.permissions ?? []).toSorted(),
      ),
  );
}
