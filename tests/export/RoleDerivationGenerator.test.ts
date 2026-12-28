import { describe, expect, it, vi } from 'vitest';
import { RoleDerivationGenerator } from '#src/lib/env/export/generators/RoleDerivationGenerator.js';
import { createWarningCollector } from '#src/lib/env/export/utils';

interface PermitClient {
  api: {
    resources: { list: () => Promise<any[]> };
    resourceRoles: { list: () => Promise<any[]> };
    resourceRelations: { list: () => Promise<any[]> };
  };
}

// Update createMockPermit to return a PermitClient
const createMockPermit = ({
  resources = [],
  resourceRoles = [],
  resourceRelations = [],
  resourcesError = null,
  rolesError = null,
  relationsError = null,
}: {
  resources?: any[];
  resourceRoles?: any[];
  resourceRelations?: any[];
  resourcesError?: Error | null;
  rolesError?: Error | null;
  relationsError?: Error | null;
} = {}): PermitClient => ({
  api: {
    resources: {
      list: resourcesError
        ? vi.fn().mockRejectedValue(resourcesError)
        : vi.fn().mockResolvedValue(resources),
    },
    resourceRoles: {
      list: rolesError
        ? vi.fn().mockRejectedValue(rolesError)
        : vi.fn().mockResolvedValue(resourceRoles),
    },
    resourceRelations: {
      list: relationsError
        ? vi.fn().mockRejectedValue(relationsError)
        : vi.fn().mockResolvedValue(resourceRelations),
    },
  },
});

const grant = (relation: string, restricted = false) => ({
  role: 'manager',
  on_resource: 'folder',
  linked_by_relation: relation,
  when: { no_direct_roles_on_object: restricted },
});

const derivedRole = (key: string, restricted: boolean, rules: ReturnType<typeof grant>[]) => ({
  id: `${key}-id`,
  key,
  name: key,
  granted_to: {
    id: `${key}-derivation-id`,
    when: { no_direct_roles_on_object: restricted },
    users_with_role: rules,
  },
});

const exportRoles = async (...resourceRoles: ReturnType<typeof derivedRole>[]) => {
  const warnings = createWarningCollector();
  const generator = new RoleDerivationGenerator(
    createMockPermit({ resources: [{ id: 'res1', key: 'document' }], resourceRoles }),
    warnings,
  );
  generator.setRoleIdMap(
    new Map([
      ['folder:manager', 'manager'],
      ['document:editor', 'document__editor'],
      ['document:viewer', 'viewer'],
    ]),
  );
  generator.setRelationIdMap(
    new Map([
      ['folder:parent:document', 'folder__parent__document'],
      ['folder:owner:document', 'folder__owner__document'],
    ]),
  );
  return { hcl: await generator.generateHCL(), warnings: warnings.getWarnings() };
};

describe('RoleDerivationGenerator', () => {
  it('generates valid HCL for role derivations', async () => {
    const mockPermit = createMockPermit({
      resources: [{ id: 'res1', key: 'document' }],
      resourceRoles: [
        {
          id: 'role1',
          key: 'document_user',
          resource: 'document',
          name: 'User',
          granted_to: {
            users_with_role: [
              {
                role: 'document_user',
                on_resource: 'document',
                linked_by_relation: 'parent',
              },
            ],
          },
        },
      ],
      resourceRelations: [
        {
          key: 'parent',
          subject_resource: 'document',
          object_resource: 'document',
        },
      ],
    });

    const generator = new RoleDerivationGenerator(mockPermit, createWarningCollector());
    generator.setRoleIdMap(new Map([['document:document_user', 'document_user']]));
    generator.setRelationIdMap(
      new Map([['document:parent:document', 'document__parent__document']]),
    );
    const hcl = await generator.generateHCL();

    expect(hcl).toContain('# Role Derivations');
    expect(hcl).toContain('resource "permitio_role_derivation"');
    expect(hcl).toContain('resource    = permitio_resource.document.key');
    expect(hcl).toContain('role        = permitio_role.document_user.key');
  });

  describe('no_direct_roles_on_object', () => {
    it('is exported once for the role that sets it, after all its derivations', async () => {
      const { hcl, warnings } = await exportRoles(
        derivedRole('editor', true, [grant('parent'), grant('owner')]),
        derivedRole('viewer', false, [grant('parent')]),
      );

      expect(hcl).toContain(`
resource "permitio_role_derivation_conditions" "document__editor" {
  resource                  = permitio_resource.document.key
  role                      = permitio_role.document__editor.key
  no_direct_roles_on_object = true
  depends_on                = [permitio_role_derivation.folder__manager__parent__document__editor, permitio_role_derivation.folder__manager__owner__document__editor]
}
`);
      expect(hcl.match(/resource "permitio_role_derivation" /gu)).toHaveLength(3);
      expect(hcl.match(/resource "permitio_role_derivation_conditions" /gu)).toHaveLength(1);
      expect(warnings).toEqual([]);
    });

    it('leaves the export unchanged when it is not set', async () => {
      const { hcl, warnings } = await exportRoles(derivedRole('viewer', false, [grant('parent')]));

      expect(hcl).toBe(`
# Role Derivations
resource "permitio_role_derivation" "folder__manager__parent__document__viewer" {
  role        = permitio_role.manager.key
  on_resource = permitio_resource.folder.key
  to_role     = permitio_role.viewer.key
  resource    = permitio_resource.document.key
  linked_by   = permitio_relation.folder__parent__document.key
}
`);
      expect(warnings).toEqual([]);
    });

    it('is not exported for a role without derivations', async () => {
      const { hcl, warnings } = await exportRoles(derivedRole('editor', true, []));

      expect(hcl).toBe('');
      expect(warnings).toEqual([]);
    });

    it('warns when only a single rule sets it', async () => {
      const { hcl, warnings } = await exportRoles(
        derivedRole('editor', false, [grant('parent', true), grant('owner')]),
      );

      expect(hcl).not.toContain('no_direct_roles_on_object');
      expect(warnings).toEqual([
        'Cannot export no_direct_roles_on_object of the rule from folder:manager to ' +
          'document:editor by relation "parent". Terraform can only set it for the whole role.',
      ]);
    });

    it('covers a rule that sets it when the role sets it too', async () => {
      const { hcl, warnings } = await exportRoles(
        derivedRole('editor', true, [grant('parent', true)]),
      );

      expect(hcl).toContain('no_direct_roles_on_object = true');
      expect(warnings).toEqual([]);
    });
  });

  it('handles resources with missing keys', async () => {
    const mockPermitWithInvalidResource = createMockPermit({
      resources: [{ id: 'res1' }], // Missing key
      resourceRoles: [],
      resourceRelations: [],
    });

    const warningCollector = createWarningCollector();
    const generator = new RoleDerivationGenerator(mockPermitWithInvalidResource, warningCollector);
    const hcl = await generator.generateHCL();

    expect(hcl).toBe('');
    expect(warningCollector.getWarnings()).toHaveLength(0);
  });

  it('handles API errors gracefully', async () => {
    const errorMockPermit = createMockPermit({
      resourcesError: new Error('API Error'),
    });

    const warningCollector = createWarningCollector();
    const generator = new RoleDerivationGenerator(errorMockPermit, warningCollector);
    const hcl = await generator.generateHCL();

    expect(hcl).toBe('');
    expect(warningCollector.getWarnings()).toContain('Failed to fetch resources: Error: API Error');
  });

  it('handles empty resources list', async () => {
    const emptyMockPermit = createMockPermit({ resources: [] });
    const generator = new RoleDerivationGenerator(emptyMockPermit, createWarningCollector());
    const hcl = await generator.generateHCL();

    expect(hcl).toBe('');
  });

  it('handles role derivation list errors', async () => {
    const mockPermitWithDerivationError = createMockPermit({
      resources: [{ id: 'res1', key: 'document' }],
      rolesError: new Error('Derivation API Error'),
      resourceRelations: [],
    });

    const warningCollector = createWarningCollector();
    const generator = new RoleDerivationGenerator(mockPermitWithDerivationError, warningCollector);
    await generator.generateHCL();

    expect(warningCollector.getWarnings()).toContain(
      "Failed to process roles for resource 'document': Error: Derivation API Error",
    );
  });

  it('handles relation mapping when Terraform IDs are not found', async () => {
    const mockPermitWithUnmappedRelations = createMockPermit({
      resources: [
        { id: 'res1', key: 'document' },
        { id: 'res2', key: 'folder' },
      ],
      resourceRoles: [
        {
          id: 'role1',
          key: 'document_user',
          resource: 'document',
          name: 'User',
          granted_to: {
            users_with_role: [
              {
                role: 'folder_user',
                on_resource: 'folder',
                linked_by_relation: 'unknown_relation',
              },
            ],
          },
        },
      ],
      resourceRelations: [],
    });

    const warningCollector = createWarningCollector();
    const generator = new RoleDerivationGenerator(
      mockPermitWithUnmappedRelations,
      warningCollector,
    );

    generator.setRelationIdMap(new Map());
    generator.setRoleIdMap(
      new Map([
        ['document:document_user', 'document__document_user'],
        ['folder:folder_user', 'folder__folder_user'],
      ]),
    );

    const hcl = await generator.generateHCL();

    expect(hcl).toBe('');
    expect(warningCollector.getWarnings().join(' ')).toContain('Unresolved relation');
  });

  it('handles role mapping when Terraform IDs are not found', async () => {
    const mockPermitWithUnmappedRoles = createMockPermit({
      resources: [{ id: 'res1', key: 'document' }],
      resourceRoles: [
        {
          id: 'role1',
          key: 'unmapped_role',
          resource: 'document',
          name: 'Unmapped Role',
          granted_to: {
            users_with_role: [
              {
                role: 'other_unmapped_role',
                on_resource: 'document',
                linked_by_relation: 'parent',
              },
            ],
          },
        },
      ],
      resourceRelations: [
        {
          key: 'parent',
          subject_resource: 'document',
          object_resource: 'document',
        },
      ],
    });

    const warningCollector = createWarningCollector();
    const generator = new RoleDerivationGenerator(mockPermitWithUnmappedRoles, warningCollector);

    generator.setRoleIdMap(new Map());
    generator.setRelationIdMap(new Map([['document:parent:document', 'parent']]));

    await generator.generateHCL();

    expect(
      warningCollector.getWarnings().some(warning => warning.includes('Role ID not found')),
    ).toBe(true);
  });
});
