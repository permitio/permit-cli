import { describe, expect, it } from 'vitest';
import { RelationGenerator } from '#src/lib/env/export/generators/RelationGenerator.js';
import { ResourceGenerator } from '#src/lib/env/export/generators/ResourceGenerator.js';
import { ResourceSetGenerator } from '#src/lib/env/export/generators/ResourceSetGenerator.js';
import { RoleDerivationGenerator } from '#src/lib/env/export/generators/RoleDerivationGenerator.js';
import { RoleGenerator } from '#src/lib/env/export/generators/RoleGenerator.js';
import { UserAttributesGenerator } from '#src/lib/env/export/generators/UserAttributesGenerator.js';
import { UserSetGenerator } from '#src/lib/env/export/generators/UserSetGenerator.js';
import { createSafeId, createWarningCollector } from '#src/lib/env/export/utils.js';
import { getMockPermit } from '#tests/export/mocks/permit.js';

const value = `C:\\temp\\new "A&B" \${var.ignored} %{if evil}\nEOT\n<&>`;
const encoded = `"C:\\\\temp\\\\new \\"A&B\\" $\${var.ignored} %%{if evil}\\nEOT\\n<&>"`;

describe('literal policy data in Terraform exports', () => {
  it('keeps action keys, resource keys and metadata distinct from their labels', async () => {
    const permit = getMockPermit();
    const warnings = createWarningCollector();
    const keys = ['invoice-v1', 'invoice_v1', '9.invoice', 'invoice.v1'];
    permit.api.resources.list.mockResolvedValue(
      keys.map(key => ({
        key,
        name: value,
        description: value,
        urn: value,
        actions: { [value]: { name: value, description: value, attributes: { tag: value } } },
        attributes: { [value]: { type: 'string', description: value } },
      })),
    );
    const generator = new ResourceGenerator(permit, warnings);
    const hcl = await generator.generateHCL();
    const labels = [...hcl.matchAll(/resource "permitio_resource" "(?<label>[^"]+)"/gu)].map(
      match => match.groups?.['label'],
    );
    expect(new Set(labels).size).toBe(keys.length);
    for (const key of keys) {
      expect(hcl).toContain(`key         = "${key}"`);
      expect(generator.exportedResources.get(key)?.key).toBe(key);
    }
    expect(hcl).toContain(`${encoded} = {`);
    expect(hcl).toContain(`"tag": ${encoded}`);
    expect(hcl).not.toMatch(/&(?:quot|amp|lt|gt);/u);
    expect(warnings.getWarnings()).toEqual([]);
  });

  it('resolves global and scoped inheritance and action groups separately', async () => {
    const permit = getMockPermit();
    const warnings = createWarningCollector();
    const resource = '9.invoice';
    permit.api.resources.list.mockResolvedValue([
      {
        key: resource,
        roles: {
          member: { name: value, permissions: ['writers'] },
          local: { name: 'Local', extends: ['member'] },
        },
      },
    ]);
    permit.api.roles.list.mockResolvedValue([
      {
        key: 'member',
        name: value,
        permissions: [`${resource}:writers`],
        attributes: { key: value },
      },
      { key: 'global', name: 'Global', extends: ['member'] },
      { key: '9.invoice__member', name: 'Other' },
    ]);
    const generator = new RoleGenerator(permit, warnings);
    const group = 'permitio_resource_action_group.writers';
    generator.setActionGroupDependencies(new Map([[`${resource}:writers`, group]]));
    const hcl = await generator.generateHCL();
    const local = generator.getRoleIdMap().get(`${resource}:member`);
    expect(local).toBeDefined();
    expect(local).not.toBe(generator.getRoleIdMap().get('member'));
    expect(local).not.toBe(generator.getRoleIdMap().get('9.invoice__member'));
    expect(hcl).toContain(`resource "permitio_role" "${local}"`);
    expect(hcl).toContain(`permitio_role.${local}`);
    expect(hcl).toContain('permitio_role.member');
    expect(hcl).toContain(`permitio_resource.${createSafeId(resource)}.key`);
    expect(hcl.match(/extends = \["member"\]/gu)).toHaveLength(2);
    expect(hcl.split(group)).toHaveLength(3);
    expect(hcl).toContain(`"key": ${encoded}`);
    expect(warnings.getWarnings()).toEqual([]);
  });

  it('preserves nested condition values, template markers and attribute keys', async () => {
    const permit = getMockPermit();
    const warnings = createWarningCollector();
    const attribute = 'Region.NAME';
    const conditions = {
      allOf: [
        { [`subject.${attribute}`]: { string_contains: value } },
        { [value]: [true, 42, null, {}, { array_intersect: 'a,b,c' }] },
      ],
    };
    permit.api.resources.list.mockResolvedValue([{ key: 'doc.v2', id: 'doc' }]);
    permit.api.resources.get.mockResolvedValue({
      attributes: {
        [attribute]: { type: 'string', description: value },
        'region.name': { type: 'string' },
      },
    });
    permit.api.conditionSets.list.mockResolvedValue([
      { key: 'User-Set', name: value, type: 'userset', conditions },
      {
        key: 'Region',
        name: value,
        type: 'resourceset',
        resource_id: 'doc',
        conditions: JSON.stringify(conditions),
      },
      { key: '__autogen_test', name: 'Autogenerated', type: 'userset', conditions },
      { key: 'test', name: 'Autogenerated', type: 'resourceset', autogenerated: true, conditions },
    ]);
    const attributes = new UserAttributesGenerator(permit, warnings);
    const users = new UserSetGenerator(permit, warnings);
    const resources = new ResourceSetGenerator(permit, warnings);
    const definitions = await attributes.generateHCL();
    users.setUserAttributes(attributes.exportedKeys);
    const userSet = await users.generateHCL();
    const resourceSet = await resources.generateHCL();
    const label = createSafeId(`user_${attribute}`);
    expect(definitions).toContain(`resource "permitio_user_attribute" "${label}"`);
    expect(definitions).toContain(`description = ${encoded}`);
    expect(userSet).toContain(`permitio_user_attribute.${label}`);
    expect(resourceSet).toContain(`permitio_resource.${createSafeId('doc.v2')}.key`);
    expect(users.exportedKeys).toEqual(new Set(['User-Set']));
    expect(resources.resourceLabels.get('Region')).toBe(createSafeId('doc.v2'));
    for (const hcl of [userSet, resourceSet]) {
      expect(hcl).toContain(`"string_contains": ${encoded}`);
      expect(hcl).toContain(`${encoded}: [`);
      expect(hcl).toContain('"array_intersect": "a,b,c"');
      expect(hcl).toContain('null');
      expect(hcl).not.toContain('Autogenerated');
    }
    expect(warnings.getWarnings()).toEqual([]);
  });

  it('retains both role derivations between the same resources, once per relation', async () => {
    const permit = getMockPermit();
    const warnings = createWarningCollector();
    const source = 'doc.v2';
    const target = 'folder';
    const keys = ['part', 'owner'];
    permit.api.resources.list.mockResolvedValue([{ key: source }, { key: target }]);
    permit.api.resourceRelations.list.mockResolvedValue(
      keys.map(key => ({ key, name: value, subject_resource: source, object_resource: target })),
    );
    permit.api.resourceRoles.list.mockResolvedValueOnce([]).mockResolvedValueOnce([
      {
        key: 'admin',
        granted_to: {
          users_with_role: [...keys, 'part'].map(relation => ({
            role: 'manager',
            on_resource: source,
            linked_by_relation: relation,
          })),
        },
      },
    ]);
    const relations = new RelationGenerator(permit, warnings);
    const grants = new RoleDerivationGenerator(permit, warnings);
    const declared = await relations.generateHCL();
    grants.setRelationIdMap(relations.getRelationIdMap());
    grants.setRoleIdMap(
      new Map([
        [`${source}:manager`, 'manager'],
        [`${target}:admin`, 'admin'],
      ]),
    );
    const resolved = await grants.generateHCL();
    expect(declared.match(/resource "permitio_relation"/gu)).toHaveLength(2);
    expect(declared).toContain(`name             = ${encoded}`);
    expect(resolved.match(/resource "permitio_role_derivation"/gu)).toHaveLength(2);
    for (const key of keys) {
      const label = createSafeId(source, key, target);
      expect(declared).toContain(`resource "permitio_relation" "${label}"`);
      expect(resolved).toContain(`permitio_relation.${label}.key`);
    }
    expect(warnings.getWarnings()).toEqual([]);
  });
  it('resolves parent set labels and reports unavailable references', async () => {
    const permit = getMockPermit();
    const warnings = createWarningCollector();
    const base = {
      type: 'resourceset',
      name: 'Drafts',
      resource_id: 'd',
      conditions: { ok: true },
    };
    permit.api.resources.list.mockResolvedValue([{ key: 'document', id: 'd' }]);
    permit.api.conditionSets.list.mockResolvedValue([
      { ...base, key: 'child', parent_id: 'p' },
      { ...base, key: 'top.level', id: 'p' },
      { ...base, key: 'orphan', parent_id: 'gone' },
      { ...base, key: 'unresolved', resource_id: 'gone' },
    ]);
    const sets = new ResourceSetGenerator(permit, warnings);
    const hcl = await sets.generateHCL();
    expect(hcl).toContain(`parent_id   = permitio_resource_set.${createSafeId('top.level')}.id`);
    expect(new Set(sets.resourceLabels.keys())).toEqual(new Set(['top.level', 'child']));
    expect(warnings.getWarnings()).toEqual([
      'Cannot resolve the parent of set "orphan".',
      'Cannot resolve the resource of set "unresolved".',
    ]);
  });

  it('rejects permissions targeting the omitted internal user resource', async () => {
    const permit = getMockPermit();
    const warnings = createWarningCollector();
    permit.api.resources.list.mockResolvedValue([{ key: '__user', actions: { read: {} } }]);
    permit.api.roles.list.mockResolvedValue([
      { key: 'admin', name: 'Admin', permissions: ['__user:read'] },
    ]);
    await new RoleGenerator(permit, warnings).generateHCL();
    expect(warnings.getWarnings()).toEqual([
      'Unresolved permission "__user:read" for role "admin".',
    ]);
  });

  it('does not bind missing scoped parents to a global role of the same name', async () => {
    const permit = getMockPermit();
    const warnings = createWarningCollector();
    permit.api.resources.list.mockResolvedValue([
      { key: 'doc', roles: { custom: { key: 'custom', extends: ['admin'] } } },
    ]);
    permit.api.roles.list.mockResolvedValue([{ key: 'admin', name: 'Administrator' }]);
    const roles = await new RoleGenerator(permit, warnings).generateHCL();
    expect(roles).not.toContain('permitio_role.admin');
    expect(warnings.getWarnings()).toEqual([
      'Cannot resolve inherited role "doc:admin" for "custom".',
    ]);
  });
});
