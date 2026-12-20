import { beforeEach, describe, expect, it, vi } from 'vitest';
import { UserSetGenerator } from '#src/lib/env/export/generators/UserSetGenerator';
import type { WarningCollector } from '#src/lib/env/export/types';

describe('UserSetGenerator', () => {
  let warningCollector: WarningCollector;
  let mockPermit: any;

  beforeEach(() => {
    warningCollector = {
      addWarning: vi.fn(),
      getWarnings: vi.fn().mockReturnValue([]),
    };
    mockPermit = {
      api: {
        conditionSets: {
          list: vi.fn(),
        },
        resources: {
          get: vi.fn(),
        },
      },
    };
  });

  it('generates empty string when no condition sets exist', async () => {
    mockPermit.api.conditionSets.list.mockResolvedValue([]);
    const generator = new UserSetGenerator(mockPermit, warningCollector);
    const result = await generator.generateHCL();
    expect(result).toBe('');
  });

  it('generates valid HCL for user sets', async () => {
    const mockConditionSets = [
      {
        key: 'us_based',
        name: 'US Based Users',
        description: 'Users from United States',
        type: 'userset',
        conditions: { location: 'US' },
        resource_id: null,
      },
      {
        key: 'premium_users',
        name: 'Premium Users',
        type: 'userset',
        conditions: { user: { subscription: 'premium' } },
        resource_id: 'subscription',
      },
      {
        key: 'resource_set',
        name: 'Resource Set',
        type: 'resourceset',
        conditions: {},
      },
    ];

    mockPermit.api.conditionSets.list.mockResolvedValue(mockConditionSets);
    mockPermit.api.resources.get.mockResolvedValue({
      attributes: {},
    });

    const generator = new UserSetGenerator(mockPermit, warningCollector);
    const result = await generator.generateHCL();

    // Basic checks
    expect(result).toContain('# User Sets');
    expect(result).toContain('resource "permitio_user_set" "us_based"');
    expect(result).toContain('resource "permitio_user_set" "premium_users"');
    expect(result).not.toContain('resource_set');
  });

  it('handles errors when fetching condition sets', async () => {
    mockPermit.api.conditionSets.list.mockRejectedValue(new Error('API error'));
    const generator = new UserSetGenerator(mockPermit, warningCollector);
    const result = await generator.generateHCL();

    expect(result).toBe('');
    expect(warningCollector.addWarning).toHaveBeenCalledWith(
      expect.stringContaining('Failed to export user sets'),
    );
  });

  it('handles empty or invalid conditions', async () => {
    const mockConditionSets = [
      {
        key: 'empty_conditions',
        name: 'Empty Conditions',
        type: 'userset',
        conditions: {},
        resource_id: null,
      },
      {
        key: 'null_conditions',
        name: 'Null Conditions',
        type: 'userset',
        conditions: null,
        resource_id: null,
      },
    ];

    mockPermit.api.conditionSets.list.mockResolvedValue(mockConditionSets);
    mockPermit.api.resources.get.mockResolvedValue({ attributes: {} });

    const generator = new UserSetGenerator(mockPermit, warningCollector);
    await generator.generateHCL();

    expect(warningCollector.addWarning).toHaveBeenCalledWith(
      'User set "empty_conditions" has no valid conditions and will be skipped.',
    );
    expect(warningCollector.addWarning).toHaveBeenCalledWith(
      'User set "null_conditions" has no valid conditions and will be skipped.',
    );
  });

  it('properly processes conditions for terraform format', async () => {
    const mockConditionSets = [
      {
        key: 'complex_conditions',
        name: 'Complex Conditions',
        type: 'userset',
        conditions: {
          allOf: [
            { 'subject.department': { equals: 'engineering' } },
            { 'subject.clearance_level': { greater_than: 3 } },
          ],
        },
        resource_id: null,
      },
    ];

    mockPermit.api.conditionSets.list.mockResolvedValue(mockConditionSets);
    mockPermit.api.resources.get.mockResolvedValue({
      attributes: {
        department: { type: 'string', description: 'User department' },
        clearance_level: {
          type: 'number',
          description: 'User clearance level',
        },
      },
    });

    const generator = new UserSetGenerator(mockPermit, warningCollector);
    const result = await generator.generateHCL();

    expect(result).toContain('resource "permitio_user_set" "complex_conditions"');
    expect(result).toContain('allOf');
    expect(result).toContain('subject.department');
    expect(result).toContain('subject.clearance_level');
  });

  it('correctly sets and uses shared user attributes', async () => {
    const mockConditionSets = [
      {
        key: 'attribute_dependent',
        name: 'Attribute Dependent',
        type: 'userset',
        conditions: {
          'subject.clearance_level': { greater_than: 5 },
        },
        resource_id: null,
      },
    ];

    mockPermit.api.conditionSets.list.mockResolvedValue(mockConditionSets);

    // Don't mock resources.get so setUserAttributes is used instead
    mockPermit.api.resources.get.mockRejectedValue(new Error('Should use shared attributes'));

    const generator = new UserSetGenerator(mockPermit, warningCollector);

    // Set shared attributes
    generator.setUserAttributes(new Set(['clearance_level']));

    const result = await generator.generateHCL();

    expect(result).toContain('resource "permitio_user_set" "attribute_dependent"');
    expect(result).toContain('permitio_user_attribute.user_clearance_level');
  });

  it('handles various condition formats', async () => {
    const mockConditionSets = [
      {
        key: 'various_formats',
        name: 'Various Formats',
        type: 'userset',
        conditions: {
          allOf: [
            { 'subject.department': { equals: 'engineering' } },
            {
              anyOf: [
                { 'subject.level': { greater_than: 3 } },
                { 'subject.role': { in: ['admin', 'manager'] } },
              ],
            },
          ],
        },
        resource_id: null,
      },
    ];

    mockPermit.api.conditionSets.list.mockResolvedValue(mockConditionSets);
    mockPermit.api.resources.get.mockResolvedValue({
      attributes: {
        department: { type: 'string', description: 'Department' },
        level: { type: 'number', description: 'Level' },
        role: { type: 'string', description: 'Role' },
      },
    });

    const generator = new UserSetGenerator(mockPermit, warningCollector);
    const result = await generator.generateHCL();

    expect(result).toContain('resource "permitio_user_set" "various_formats"');
    expect(result).toContain('allOf');
    expect(result).toContain('anyOf');
    expect(result).toContain('subject.department');
    expect(result).toContain('subject.level');
    expect(result).toContain('subject.role');
  });

  it('properly processes string conditions', async () => {
    const mockConditionSets = [
      {
        key: 'string_condition',
        name: 'String Condition',
        type: 'userset',
        conditions: JSON.stringify({
          'subject.email': { contains: '@example.com' },
        }),
        resource_id: null,
      },
    ];

    mockPermit.api.conditionSets.list.mockResolvedValue(mockConditionSets);
    mockPermit.api.resources.get.mockResolvedValue({ attributes: {} });

    const generator = new UserSetGenerator(mockPermit, warningCollector);
    const result = await generator.generateHCL();

    expect(result).toContain('resource "permitio_user_set" "string_condition"');
    expect(result).toContain('subject.email');
    expect(result).toContain('@example.com');
  });
});
