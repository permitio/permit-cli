import { afterEach, describe, expect, it, vi } from 'vitest';
import { ConditionSetGenerator } from '#src/lib/env/export/generators/ConditionSetGenerator.js';
import { createExportClient } from '#src/lib/env/export/client.js';

const resourceSet = 'No_approval_In_Region_Change';
const grant = {
  user_set: '__autogen_member',
  resource_set: resourceSet,
  permission: 'change:make',
};
const scope = { project_id: 'project', environment_id: 'environment' };

function generate(rules: (typeof grant & { key?: string })[]) {
  vi.stubGlobal('fetch', async (request: Request) => {
    const url = new URL(request.url);
    if (!url.pathname.endsWith('/set_rules')) throw new Error('Unexpected export request');
    const start = (Number(url.searchParams.get('page')) - 1) * 100;
    return Response.json(rules.slice(start, start + 100));
  });
  const client = createExportClient('test-key', scope);
  return new ConditionSetGenerator(client, {
    userSets: new Set(['staff', 'staff-east', 'staff_east']),
    resourceSetLabels: new Map([[resourceSet, 'change']]),
    resources: new Map([
      ['change', { actions: { make: {}, read: {}, [`\${name}`]: {} } }],
      ['other', { actions: { make: {} } }],
    ]),
    roleIds: new Map([['member', 'global_member']]),
    globalPermissions: new Map([['member', ['change:read']]]),
  }).generateHCL();
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('Condition set grants', () => {
  it('grants a role access to a resource set once, even across pages', async () => {
    const first = Array.from({ length: 100 }, () => ({ ...grant, user_set: 'staff' }));
    const hcl = await generate([...first, grant, grant]);
    expect(hcl.match(/resource "permitio_condition_set_rule"/gu)).toHaveLength(2);
    expect(hcl).toMatch(/user_set\s*= permitio_user_set.staff.key/u);
    expect(hcl).toMatch(/user_set\s*= permitio_role.global_member.key/u);
    expect(hcl.match(/is_role\s*= true/gu)).toHaveLength(1);
    expect(hcl).toContain(`permitio_resource_set.${resourceSet}.key`);
    expect(hcl).toContain('"change:make"');
  });

  it('keeps grants on entire resources, excluding those already on the role', async () => {
    const all = { ...grant, resource_set: '__autogen_change' };
    const hcl = await generate([
      all,
      { ...all, user_set: 'staff' },
      { ...all, permission: 'change:read' },
    ]);
    expect(hcl.match(/resource_set\s*= permitio_resource.change.key/gu)).toHaveLength(2);
    expect(hcl.match(/is_resource\s*= true/gu)).toHaveLength(2);
    expect(hcl.match(/is_role\s*= true/gu)).toHaveLength(1);
    expect(hcl).not.toContain('change:read');
  });

  it('keeps distinct grant addresses and escapes permission literals', async () => {
    const hcl = await generate(
      ['staff-east', 'staff_east'].map(user_set => ({
        ...grant,
        user_set,
        permission: `change:\${name}`,
      })),
    );
    const labels = hcl.match(/resource "permitio_condition_set_rule" "[^"]+"/gu);
    expect(new Set(labels).size).toBe(2);
    expect(hcl).toContain(`"change:$\${name}"`);
  });

  it.each([
    { user_set: '__autogen_missing' },
    { resource_set: '__autogen_missing' },
    { user_set: 'missing' },
    { resource_set: 'missing' },
  ])('rejects unresolved references instead of writing partial grants %o', async missing => {
    await expect(generate([{ ...grant, ...missing }])).rejects.toThrow(/missing.*change:make/u);
  });

  it.each(['change:archive', 'other:make'])(
    'rejects a permission that does not belong to the resource set, %s',
    async permission => {
      await expect(generate([{ ...grant, permission }])).rejects.toThrow(permission);
    },
  );

  it('preserves rule keys and rejects conflicting declarations', async () => {
    const rule = { ...grant, key: 'member_in_region' };
    const hcl = await generate([rule]);
    expect(hcl).toContain('resource "permitio_condition_set_rule" "member_in_region"');
    await expect(generate([rule, { ...rule, user_set: 'staff' }])).rejects.toThrow(
      'Different grants share a condition set rule key',
    );
  });

  it('omits empty sections', async () => {
    await expect(generate([])).resolves.toBe('');
  });
});
