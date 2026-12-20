import { describe, expect, it } from 'vitest';
import { templates } from '#src/lib/env/template/definitions.js';

describe('Bundled policy templates', () => {
  it.each([
    ['blog-access', 'comment', 'create', 9],
    ['blogging-platform', 'Comment', 'create', 13],
    ['expense-approval-system-policy', 'expense', 'submit', 21],
    ['fga-tradeoffs', 'visit', 'read', 28],
    ['gateway-api-authorization', 'Comment', 'read', 14],
    ['mesa-verde-banking-demo', 'Wire_Transfer', 'approve', 27],
    ['orm-data-filtering', 'project', 'read', 6],
  ] as const)('retains the %s wizard example and policy size', (name, resource, action, size) => {
    const template = templates.get(name);
    if (!template) throw new Error(`Missing template ${name}`);
    const [example] = template.resources;
    expect(example?.key).toBe(resource);
    expect(Object.keys(example?.actions ?? {})[0]).toBe(action);
    expect(Object.values(template).flat()).toHaveLength(size);
  });

  for (const [name, policy] of templates) {
    it(`resolves every permission, set and role derivation in ${name}`, () => {
      const actions = new Set(
        policy.resources.flatMap(({ key, actions: entries }) =>
          Object.keys(entries).map(action => `${key}:${action}`),
        ),
      );
      for (const role of policy.roles) {
        for (const permission of role.permissions ?? []) expect(actions).toContain(permission);
      }
      for (const role of policy.resourceRoles) {
        for (const action of role.permissions ?? []) {
          expect(actions).toContain(`${role.resource}:${action}`);
        }
      }
      for (const rule of policy.rules) {
        expect(actions).toContain(rule.permission);
        if (rule.is_role) {
          expect(policy.roles).toContainEqual(expect.objectContaining({ key: rule.user_set }));
        } else {
          expect(policy.sets).toContainEqual(
            expect.objectContaining({ key: rule.user_set, type: 'userset' }),
          );
        }
        expect(rule.is_resource).toBe(false);
        expect(policy.sets).toContainEqual(
          expect.objectContaining({
            key: rule.resource_set,
            type: 'resourceset',
            resource: rule.permission.split(':')[0],
          }),
        );
      }
      for (const grant of policy.derivations) {
        expect(policy.resourceRoles).toContainEqual(
          expect.objectContaining({ resource: grant.on_resource, key: grant.role }),
        );
        expect(policy.resourceRoles).toContainEqual(
          expect.objectContaining({ resource: grant.resource, key: grant.to_role }),
        );
        expect(policy.relations).toContainEqual(
          expect.objectContaining({
            key: grant.linked_by_relation,
            resource: grant.resource,
            subject_resource: grant.on_resource,
          }),
        );
      }
    });
  }

  it('keeps the free-post grant scoped to Readers and non-premium posts', () => {
    const policy = templates.get('blogging-platform');
    expect(policy?.rules).toEqual([
      {
        user_set: 'Reader',
        resource_set: 'Free_Post',
        permission: 'Post:read',
        is_role: true,
        is_resource: false,
      },
    ]);
    expect(policy?.sets.find(set => set.key === 'Free_Post')?.conditions).toEqual({
      allOf: [{ allOf: [{ 'resource.premium': { equals: false } }] }],
    });
    expect(policy?.roles.find(role => role.key === 'Reader')?.permissions).not.toContain(
      'Post:read',
    );
  });
});
