import { describe, expect, it, vi } from 'vitest';
import { ResourceSetGenerator } from '#src/lib/env/export/generators/ResourceSetGenerator.js';
import { createWarningCollector } from '#src/lib/env/export/utils';

describe('ResourceSetGenerator', () => {
  const mockPermit = {
    api: {
      conditionSets: {
        list: vi.fn().mockResolvedValue([
          {
            key: 'test-set',
            name: 'Test Set',
            description: 'Test resource set',
            type: 'resourceset',
            conditions: { attribute: 'value' },
            resource_id: 'document',
          },
          {
            key: 'user-set',
            name: 'User Set',
            type: 'userset',
            conditions: 'user.department == "IT"',
            resource_id: 'user',
          },
        ]),
      },
      resources: {
        list: vi.fn().mockResolvedValue([
          { id: 'document', key: 'document' },
          { id: 'user', key: 'user' },
        ]),
      },
    },
  };

  it('generates valid HCL for resource sets', async () => {
    const generator = new ResourceSetGenerator(mockPermit as any, createWarningCollector());

    const hcl = await generator.generateHCL();

    expect(hcl).toContain('# Resource Sets');
    expect(hcl).toContain('resource "permitio_resource_set" "test-set"');

    expect(hcl).toContain('key         = "test-set"');
    expect(hcl).toContain('name        = "Test Set"');
    expect(hcl).toContain('resource    = permitio_resource.document.key');

    expect(hcl).toContain('conditions  = jsonencode({');
    expect(hcl).toContain('"attribute": "value"');

    // Dependency check
    expect(hcl).toContain('depends_on  = [');
    expect(hcl).toContain('permitio_resource.document');

    // Negative assertions
    expect(hcl).not.toContain('user-set');
    expect(hcl).not.toContain('userset');
  });

  it('rejects non-JSON conditions instead of injecting a raw expression', async () => {
    const mockPermitWithStringConditions = {
      api: {
        conditionSets: {
          list: vi.fn().mockResolvedValue([
            {
              key: 'string-condition-set',
              name: 'String Condition Set',
              type: 'resourceset',
              conditions: 'resource.owner == user.id',
              resource_id: 'document',
            },
          ]),
        },
        resources: {
          list: vi.fn().mockResolvedValue([{ id: 'document', key: 'document' }]),
        },
      },
    };

    const warnings = createWarningCollector();
    const generator = new ResourceSetGenerator(mockPermitWithStringConditions as any, warnings);

    const hcl = await generator.generateHCL();

    expect(hcl).toBe('');
    expect(warnings.getWarnings()).toEqual([
      'Invalid JSON conditions on set "string-condition-set".',
    ]);
  });

  it('returns empty string when no resource sets exist', async () => {
    const emptyMockPermit = {
      api: {
        conditionSets: {
          list: vi.fn().mockResolvedValue([
            {
              key: 'user-set',
              name: 'User Set',
              type: 'userset',
              conditions: 'user.department == "IT"',
            },
          ]),
        },
      },
    };

    const generator = new ResourceSetGenerator(emptyMockPermit as any, createWarningCollector());

    const hcl = await generator.generateHCL();
    expect(hcl).toBe('');
  });

  it('handles API errors gracefully', async () => {
    const errorMockPermit = {
      api: {
        conditionSets: {
          list: vi.fn().mockRejectedValue(new Error('API Error')),
        },
      },
    };

    const warningCollector = createWarningCollector();
    const generator = new ResourceSetGenerator(errorMockPermit as any, warningCollector);

    const hcl = await generator.generateHCL();

    expect(hcl).toBe('');
    expect(warningCollector.getWarnings()).toContain(
      'Failed to export resource sets: Error: API Error',
    );
  });
});
