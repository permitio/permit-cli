import { z } from 'zod';
import type { MigrationClient } from '#src/lib/env/migration/client.js';

const key = z.string().min(1);
const attributes = z
  .record(z.string(), z.unknown())
  .nullish()
  .transform(value => value ?? {});
const tenant = z.object({
  id: key.optional(),
  key,
  name: key,
  description: z.string().nullish(),
  attributes,
});
const user = z.object({
  id: key.optional(),
  key,
  email: z.string().nullish(),
  first_name: z.string().nullish(),
  last_name: z.string().nullish(),
  attributes,
  associated_tenants: z.array(z.object({ tenant: key })).default([]),
});
const instance = z.object({ id: key.optional(), key, tenant: key, resource: key, attributes });
const assignment = z.object({
  tenant: key.nullish(),
  tenant_id: key.optional(),
  role: key,
  user: key,
  user_id: key.optional(),
  resource_instance: key.nullish(),
  resource_instance_id: key.nullish(),
});
const tuple = z.object({ tenant: key, subject: key, relation: key, object: key });
const resource = z.object({
  id: key.optional(),
  key,
  roles: z.record(key, z.unknown()).nullish(),
  relations: z.record(key, z.object({ resource: key })).nullish(),
});

type Item =
  | { group: 'tenants'; body: Omit<z.infer<typeof tenant>, 'id'> }
  | { group: 'users'; body: Omit<z.infer<typeof user>, 'id' | 'associated_tenants'> }
  | { group: 'resourceInstances'; body: Omit<z.infer<typeof instance>, 'id'> }
  | { group: 'relationshipTuples'; body: z.infer<typeof tuple> }
  | {
      group: 'memberships' | 'roleAssignments';
      body: { user: string; tenant: string; role: string; resource_instance?: string };
    };

export type Group = Item['group'];
export type Fact = Item & { identifier: string; endpoint: string; dependencies: string[] };

const endpoints: Record<Group, string> = {
  tenants: 'tenants',
  users: 'users',
  memberships: 'role_assignments',
  resourceInstances: 'resource_instances',
  roleAssignments: 'role_assignments',
  relationshipTuples: 'relationship_tuples',
};

function byId(rows: { id?: string | undefined; key: string }[]) {
  const keys = new Map<string, string>();
  for (const row of rows) {
    if (row.id) {
      keys.set(row.id, row.key);
      keys.set(row.id.replaceAll('-', ''), row.key);
    }
  }
  return keys;
}

function membershipKey(userKey: string, tenantKey: string) {
  return JSON.stringify([userKey, tenantKey]);
}

function resolveGrantKey(
  kind: 'user' | 'tenant' | 'instance',
  keys: Map<string, string>,
  id: string | null | undefined,
  value: string | null | undefined,
) {
  const resolved = keys.get(id ?? '');
  const ref = value && (keys.get(value) ?? value);
  const shortKey =
    kind === 'instance' && resolved ? resolved.slice(resolved.indexOf(':') + 1) : undefined;
  if (resolved && ref && ref !== resolved && ref !== shortKey) {
    throw new Error(`Inconsistent ${kind} ID and key in a role grant. Check the environment.`);
  }
  const result = resolved ?? ref;
  if (kind === 'instance' && !result?.includes(':')) {
    throw new Error('Cannot copy an instance grant without a resource and instance key.');
  }
  if (!result) throw new Error(`Cannot resolve the ${kind} of a role grant.`);
  return result;
}

/** Project API read models onto portable write fields in dependency order. */
export async function readFacts(
  client: MigrationClient,
  { skipUsers, skipResources }: { skipUsers: boolean; skipResources: boolean },
) {
  const facts = new Map<string, Fact>();
  function add(item: Item, identifier: string, dependencies: string[] = []) {
    const id = `${item.group}:${identifier}`;
    if (facts.has(id)) throw new Error(`Found duplicate record ${id}. Verify the environment.`);
    facts.set(id, { ...item, identifier, endpoint: endpoints[item.group], dependencies });
  }

  const tenants = await client.list('tenants', tenant);
  const tenantKeys = byId(tenants);
  for (const { id: _id, ...body } of tenants) {
    add({ group: 'tenants', body }, body.key);
  }
  const users = skipUsers ? [] : await client.list('users', user);
  const userKeys = byId(users);
  for (const { id: _id, associated_tenants: _memberships, ...body } of users) {
    add({ group: 'users', body }, body.key);
  }
  for (const row of users) {
    for (const { tenant: team } of row.associated_tenants) {
      // Permit accepts this reserved role for membership without granting a tenant role.
      const body = { user: row.key, tenant: team, role: '__role_tenant_association' };
      add({ group: 'memberships', body }, membershipKey(row.key, team), [
        `users:${row.key}`,
        `tenants:${team}`,
      ]);
    }
  }

  const resources = skipResources ? [] : await client.list('resources', resource, 'schema');
  const instances = new Map<string, string>();
  if (!skipResources) {
    const resourceKeys = byId(resources);
    // An instance created with IDs can echo them instead of the resource and tenant keys.
    for (const { id, ...body } of await client.list('resource_instances', instance)) {
      body.resource = resourceKeys.get(body.resource) ?? body.resource;
      body.tenant = tenantKeys.get(body.tenant) ?? body.tenant;
      const ref = `${body.resource}:${body.key}`;
      if (id) {
        instances.set(id, ref);
        instances.set(id.replaceAll('-', ''), ref);
      }
      add({ group: 'resourceInstances', body }, ref, [`tenants:${body.tenant}`]);
    }
  }

  if (!skipUsers) {
    for (const row of await client.list('role_assignments', assignment)) {
      const instanceRef = row.resource_instance ?? row.resource_instance_id;
      if (!instanceRef || !skipResources) {
        const ref =
          instanceRef &&
          resolveGrantKey('instance', instances, row.resource_instance_id, row.resource_instance);
        const team = resolveGrantKey('tenant', tenantKeys, row.tenant_id, row.tenant);
        const assignee = resolveGrantKey('user', userKeys, row.user_id, row.user);
        const body = {
          tenant: team,
          user: assignee,
          role: row.role,
          ...(ref ? { resource_instance: ref } : {}),
        };
        const dependencies = [`users:${assignee}`, `tenants:${team}`];
        const membership = `memberships:${membershipKey(assignee, team)}`;
        if (facts.has(membership)) dependencies.push(membership);
        if (ref) dependencies.push(`resourceInstances:${ref}`);
        add({ group: 'roleAssignments', body }, JSON.stringify(body), dependencies);
      }
    }
  }
  if (!skipResources) {
    for (const body of await client.list('relationship_tuples', tuple)) {
      add({ group: 'relationshipTuples', body }, JSON.stringify(body), [
        `tenants:${body.tenant}`,
        `resourceInstances:${body.subject}`,
        `resourceInstances:${body.object}`,
      ]);
    }
  }
  return { facts, resources };
}

/** Require the role, resource and relation keys actually used by the selected facts. */
export async function checkSchema(
  source: Map<string, Fact>,
  destination: MigrationClient,
  resources: z.infer<typeof resource>[],
) {
  const all = [...source.values()];
  const needsRoles = all.some(
    fact => fact.group === 'roleAssignments' && !fact.body.resource_instance,
  );
  const roles = needsRoles ? await destination.list('roles', z.object({ key }), 'schema') : [];
  const roleKeys = new Set(roles.map(row => row.key));
  const byResource = new Map(resources.map(row => [row.key, row]));

  if (byResource.size !== resources.length || roleKeys.size !== roles.length) {
    throw new Error('Target schema has duplicate resource or role keys. Check the target.');
  }
  for (const fact of all) {
    if (fact.group === 'resourceInstances' && !byResource.has(fact.body.resource)) {
      throw new Error(
        `Copy the missing resource ${fact.body.resource} to the target schema first.`,
      );
    }
    if (fact.group === 'roleAssignments') {
      const { role, resource_instance: ref } = fact.body;
      const type = ref?.split(':', 1)[0];
      const exists = type
        ? Object.hasOwn(byResource.get(type)?.roles ?? {}, role)
        : roleKeys.has(role);
      if (!exists) {
        throw new Error(
          `Copy the missing role ${type ? `${type}:` : ''}${role} to the target first.`,
        );
      }
    }
    if (fact.group === 'relationshipTuples') {
      const { subject, relation, object } = fact.body;
      const [parent] = subject.split(':');
      const [child] = object.split(':');
      if (!child || byResource.get(child)?.relations?.[relation]?.resource !== parent) {
        throw new Error(
          `Check target relation ${relation} from ${parent} to ${child} before migrating.`,
        );
      }
    }
  }
}
