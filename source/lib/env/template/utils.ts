import { isDeepStrictEqual } from 'node:util';
import createClient from 'openapi-fetch';
import { getPermitApiUrl } from '#src/config.js';
import type { ApiKeyScope } from '#src/hooks/useApiKeyApi.js';
import type { components, paths } from '#src/lib/api/v1.js';
import { templates } from '#src/lib/env/template/definitions.js';
import type { Template } from '#src/lib/env/template/definitions.js';
import {
  checkResource,
  checkRole,
  requireMatch,
  validateTemplate,
} from '#src/lib/env/template/validate.js';

const schema = '/v2/schema/{proj_id}/{env_id}';
const resources = `${schema}/resources`;
const roles = `${schema}/roles`;
const attributes = `${schema}/users/attributes`;
const resourceRoles = `${resources}/{resource_id}/roles`;
const relations = `${resources}/{resource_id}/relations`;
const grants = `${resourceRoles}/{role_id}/implicit_grants`;
const sets = `${schema}/condition_sets`;
const rules = '/v2/facts/{proj_id}/{env_id}/set_rules';

interface Page {
  page: number;
  per_page: number;
}
type Result<T> = Promise<{ response: Response; data?: T }>;
type List<T> = T[] | { data: T[]; total_count: number };
type Scope = Pick<ApiKeyScope, 'project_id' | 'environment_id'>;

export function listTemplates() {
  return [...templates.keys()].toSorted();
}

async function read<T>(request: Result<T>, label: string): Promise<T> {
  const result = await request.catch(() => {
    throw new Error(`Permit request failed for ${label}. Check connectivity and retry.`);
  });
  if (!result.response.ok) {
    throw new Error(`Permit rejected ${label} (HTTP ${result.response.status}).`);
  }
  if (result.data === undefined || result.data === null) {
    throw new Error(`Empty Permit response for ${label}.`);
  }
  return result.data;
}

async function list<T extends { key: string }>(
  label: string,
  getPage: (query: Page) => Result<List<T>>,
) {
  const items = new Map<string, T>();
  const perPage = 100;
  for (let page = 1; ; page++) {
    const result = await read(getPage({ page, per_page: perPage }), label);
    const rows = Array.isArray(result) ? result : result.data;
    if (!Array.isArray(rows)) throw new TypeError(`Expected a list of ${label}.`);
    for (const row of rows) {
      if (typeof row?.key !== 'string' || !row.key || items.has(row.key)) {
        throw new Error(`Missing or duplicate key in ${label}. Check the environment and retry.`);
      }
      items.set(row.key, row);
    }
    if (Array.isArray(result)) {
      if (rows.length < perPage) return items;
    } else {
      const { total_count: total } = result;
      if (items.size === total) return items;
      if (!Number.isSafeInteger(total) || total < items.size || rows.length === 0) {
        throw new Error(`Incomplete list of ${label}. Retry before applying the template.`);
      }
    }
  }
}

interface Write {
  label: string;
  execute: () => Promise<unknown>;
}

async function planTemplate(
  template: Template,
  apiKey: string,
  path: { proj_id: string; env_id: string },
) {
  const client = createClient<paths>({
    baseUrl: getPermitApiUrl(),
    headers: { Authorization: `Bearer ${apiKey}` },
  });
  const params = { path };
  const writes: Write[] = [];
  function schedule(label: string, create: () => Result<unknown>) {
    writes.push({ label, execute: () => read(create(), label) });
  }
  const existing = await list('resources', query =>
    client.GET(resources, { params: { path, query: { ...query, include_built_in: true } } }),
  );
  const ids = new Map<string, string>();
  for (const body of template.resources) {
    const found = existing.get(body.key);
    if (found) {
      checkResource(body, found);
      ids.set(body.key, found.id);
    } else {
      const label = `resource "${body.key}"`;
      writes.push({
        label,
        execute: async () => {
          const created = await read(client.POST(resources, { params, body }), label);
          if (created.key !== body.key || typeof created.id !== 'string' || !created.id) {
            throw new Error(`Permit did not confirm the ID for ${label}.`);
          }
          ids.set(body.key, created.id);
        },
      });
    }
  }

  if (template.userAttributes.length > 0) {
    const current = await list('user attributes', query =>
      client.GET(attributes, { params: { path, query } }),
    );
    for (const body of template.userAttributes) {
      const label = `user attribute "${body.key}"`;
      const found = current.get(body.key);
      if (found) requireMatch(label, found.type === body.type);
      else schedule(label, () => client.POST(attributes, { params, body }));
    }
  }

  if (template.roles.length > 0) {
    const current = await list('roles', query => client.GET(roles, { params: { path, query } }));
    for (const body of template.roles) {
      const label = `role "${body.key}"`;
      const found = current.get(body.key);
      if (found) checkRole(label, body, found);
      else schedule(label, () => client.POST(roles, { params, body }));
    }
  }

  const scoped = new Map<string, components['schemas']['ResourceRoleRead']>();
  for (const { key } of template.resources) {
    const nested = { path: { ...path, resource_id: key } };
    const wanted = template.resourceRoles.filter(role => role.resource === key);
    const current =
      existing.has(key) && wanted.length > 0
        ? await list(`roles on "${key}"`, query =>
            client.GET(resourceRoles, { params: { ...nested, query } }),
          )
        : undefined;
    for (const { resource, ...body } of wanted) {
      const roleKey = `${resource}:${body.key}`;
      const label = `resource role "${roleKey}"`;
      const found = current?.get(body.key);
      if (found) {
        checkRole(label, body, found);
        scoped.set(roleKey, found);
      } else {
        schedule(label, () => client.POST(resourceRoles, { params: nested, body }));
      }
    }

    const links = template.relations.filter(link => link.resource === key);
    const existingLinks =
      existing.has(key) && links.length > 0
        ? await list(`relations on "${key}"`, query =>
            client.GET(relations, { params: { ...nested, query } }),
          )
        : undefined;
    for (const { resource, ...body } of links) {
      const label = `relation "${resource}:${body.key}"`;
      const found = existingLinks?.get(body.key);
      if (found) {
        const subjectId = ids.get(body.subject_resource);
        requireMatch(
          label,
          subjectId !== undefined &&
            (found.subject_resource === body.subject_resource ||
              found.subject_resource === subjectId) &&
            (found.subject_resource_id === undefined || found.subject_resource_id === subjectId),
        );
      } else {
        schedule(label, () => client.POST(relations, { params: nested, body }));
      }
    }
  }

  for (const { resource, to_role: target, ...body } of template.derivations) {
    const label = `role derivation "${body.on_resource}:${body.role}" to "${resource}:${target}"`;
    const role = scoped.get(`${resource}:${target}`);
    if (role?.granted_to && !Array.isArray(role.granted_to.users_with_role)) {
      throw new TypeError(`Missing grant metadata for ${label}.`);
    }
    // A role-wide restriction also applies to every individual grant on this role.
    requireMatch(
      label,
      !role?.granted_to?.when?.no_direct_roles_on_object || body.when.no_direct_roles_on_object,
    );
    const found = role?.granted_to?.users_with_role.find(
      grant =>
        grant.role === body.role &&
        grant.on_resource === body.on_resource &&
        grant.linked_by_relation === body.linked_by_relation,
    );
    if (found) {
      requireMatch(
        label,
        (found.when?.no_direct_roles_on_object ?? false) === body.when.no_direct_roles_on_object,
      );
    } else {
      const destination = { path: { ...path, resource_id: resource, role_id: target } };
      schedule(label, () => client.POST(grants, { params: destination, body }));
    }
  }

  if (template.sets.length > 0) {
    const current = await list('condition sets', query =>
      client.GET(sets, { params: { path, query } }),
    );
    for (const { resource, ...set } of template.sets) {
      const label = `condition set "${set.key}"`;
      const found = current.get(set.key);
      if (found) {
        requireMatch(
          label,
          !found.autogenerated &&
            found.type === set.type &&
            (found.parent_id ?? null) === (set.parent_id ?? null) &&
            (resource
              ? ids.has(resource) && ids.get(resource) === found.resource_id
              : !found.resource_id) &&
            isDeepStrictEqual(found.conditions, set.conditions),
        );
      } else {
        writes.push({
          label,
          execute: () => {
            const id = resource && ids.get(resource);
            if (resource && !id) throw new Error(`Missing resource ID for ${label}.`);
            const body = {
              ...set,
              autogenerated: false,
              ...(id ? { resource_id: id } : {}),
              // OpenAPI declares free-form condition objects as Record<string, never>.
              conditions: set.conditions as Record<string, never>,
            };
            return read(client.POST(sets, { params, body }), label);
          },
        });
      }
    }
  }

  if (template.rules.length > 0) {
    const current = await list('condition set rules', query =>
      client.GET(rules, { params: { path, query } }),
    );
    const assigned = new Set<string>();
    for (const rule of current.values()) {
      if (!rule.user_set || !rule.resource_set || !rule.permission) {
        throw new Error('Incomplete condition set rule. Check the environment and retry.');
      }
      assigned.add(JSON.stringify([rule.user_set, rule.resource_set, rule.permission]));
    }
    for (const body of template.rules) {
      const subject = body.is_role ? `__autogen_${body.user_set}` : body.user_set;
      const target = body.is_resource ? `__autogen_${body.resource_set}` : body.resource_set;
      const id = JSON.stringify([subject, target, body.permission]);
      if (!assigned.has(id)) {
        assigned.add(id);
        const label = `rule "${body.user_set}" → "${body.permission}" on "${body.resource_set}"`;
        writes.push({
          label,
          execute: async () => {
            const created = await read(client.POST(rules, { params, body }), label);
            const confirmed =
              Array.isArray(created) &&
              created.some(
                rule =>
                  rule?.user_set === subject &&
                  rule.resource_set === target &&
                  rule.permission === body.permission,
              );
            if (!confirmed) throw new Error('Permit did not confirm the requested grant.');
          },
        });
      }
    }
  }
  return writes;
}

/**
 * Apply a bundled policy to one validated environment, creating only absent objects.
 *
 * @param name Bundled policy name.
 * @param apiKey Environment API key from the authentication provider.
 * @param scope Scope already validated for this key.
 * @returns The example resource and action for the setup wizard and number of completed writes.
 */
export async function applyTemplate(name: string, apiKey: string, scope: Scope) {
  if (!apiKey.trim()) throw new Error('A Permit environment API key is required.');
  if (!scope.project_id || !scope.environment_id) {
    throw new Error('Select a project and environment before applying a template.');
  }
  const template = templates.get(name);
  if (!template) {
    throw new Error('Unknown template. Run permit env template list to see available names.');
  }
  const example = validateTemplate(template);
  const writes = await planTemplate(template, apiKey, {
    proj_id: scope.project_id,
    env_id: scope.environment_id,
  });
  let completed = 0;
  for (const write of writes) {
    try {
      await write.execute();
    } catch (error) {
      const reason = error instanceof Error ? error.message : 'Unknown error.';
      throw new Error(
        `Stopped at ${write.label} after ${completed} of ${writes.length} changes. ` +
          `${reason} Check the environment and rerun to resume.`,
        { cause: error },
      );
    }
    completed++;
  }
  return { ...example, completed };
}
