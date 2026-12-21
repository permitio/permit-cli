import { beforeEach, describe, expect, it, vi } from 'vitest';
import { UserAttributesGenerator } from '#src/lib/env/export/generators/UserAttributesGenerator.js';
import { createWarningCollector } from '#src/lib/env/export/utils.js';
import type { ExportClient } from '#src/lib/env/export/client.js';

describe('UserAttributesGenerator', () => {
  let generator: UserAttributesGenerator;
  let mockPermit: { api: any };
  let warningCollector: ReturnType<typeof createWarningCollector>;

  beforeEach(() => {
    mockPermit = {
      api: {
        resources: {
          get: vi.fn().mockResolvedValue({
            attributes: {
              department: {
                type: 'string',
                description: 'User department',
              },
              age: {
                type: 'number',
              },
            },
          }),
        },
      },
    };

    warningCollector = createWarningCollector();
    generator = new UserAttributesGenerator(mockPermit as ExportClient, warningCollector);
  });

  it('generates valid HCL for user attributes', async () => {
    const hcl = await generator.generateHCL();

    // Check that the HCL contains the user attributes header
    expect(hcl).toContain('# User Attributes');

    // Check that attribute entries are present without focusing on specific formatting
    expect(hcl).toContain('permitio_user_attribute');
    expect(hcl).toContain('department');
    expect(hcl).toContain('age');
    expect(hcl).toContain('string');
    expect(hcl).toContain('number');
    expect(hcl).toContain('User department');
  });

  it('handles empty attributes list', async () => {
    // Set up resources.get to return a resource with no attributes
    mockPermit.api.resources.get.mockResolvedValueOnce({
      attributes: {},
    });

    const hcl = await generator.generateHCL();
    expect(hcl).toBe('');
  });

  it('generates HCL without description for attributes missing it', async () => {
    mockPermit.api.resources.get.mockResolvedValueOnce({
      attributes: {
        simple: {
          type: 'string',
        },
      },
    });

    const hcl = await generator.generateHCL();

    // Check for the attribute presence
    expect(hcl).toContain('permitio_user_attribute');
    expect(hcl).toContain('simple');
    expect(hcl).toContain('type');
    expect(hcl).toContain('string');

    // Expect a description line with an empty value
    const lines = hcl.split('\n');
    const descriptionLine = lines.find(line => line.includes('description'));
    expect(descriptionLine).toMatch(/description\s*=\s*""/u);
  });

  it('filters out built-in attributes', async () => {
    mockPermit.api.resources.get.mockResolvedValueOnce({
      attributes: {
        department: {
          type: 'string',
          description: 'User department',
        },
        email: {
          type: 'string',
          description: 'Built in attribute for email',
        },
      },
    });

    const hcl = await generator.generateHCL();

    // Should include the custom attribute
    expect(hcl).toContain('department');

    // Should not include the built-in attribute
    expect(hcl).not.toContain('email');
    expect(hcl).not.toContain('Built in attribute for email');
  });

  it('keeps custom name fields and descriptions mentioning built-in attributes', async () => {
    mockPermit.api.resources.get.mockResolvedValueOnce({
      attributes: {
        key: { type: 'string' },
        roles: { type: 'array' },
        email: { type: 'string' },
        first_name: { type: 'string' },
        last_name: { type: 'string' },
        contact: { type: 'string', description: 'Overrides the built-in attribute' },
      },
    });
    const hcl = await generator.generateHCL();
    expect(hcl.match(/resource "permitio_user_attribute"/gu)).toHaveLength(3);
    expect(generator.exportedKeys).toEqual(new Set(['first_name', 'last_name', 'contact']));
  });

  it('handles API errors', async () => {
    mockPermit.api.resources.get.mockRejectedValueOnce(new Error('API Error'));

    const hcl = await generator.generateHCL();
    expect(hcl).toBe('');

    // Check that a warning was recorded
    const warnings = warningCollector.getWarnings();
    expect(warnings.length).toBeGreaterThan(0);

    const exportErrorWarning = warnings.find(warning =>
      warning.includes('Failed to export user attributes'),
    );
    expect(exportErrorWarning).toBeDefined();
  });

  it('normalizes attribute types correctly', async () => {
    mockPermit.api.resources.get.mockResolvedValueOnce({
      attributes: {
        boolField: {
          type: 'boolean',
        },
        objectField: {
          type: 'object',
        },
        unknownField: {
          type: 'unknown',
        },
      },
    });

    const hcl = await generator.generateHCL();

    // Check normalized keys are present
    expect(hcl).toContain('boolField');
    expect(hcl).toContain('objectField');
    expect(hcl).toContain('unknownField');

    // Use regex matching to account for formatting differences in the generated HCL
    expect(hcl).toMatch(/type\s*=\s*"bool"/u);
    expect(hcl).toMatch(/type\s*=\s*"object"/u);
    expect(hcl).toMatch(/type\s*=\s*"string"/u);

    // Check for warning about unknown type
    const warnings = warningCollector.getWarnings();
    const unknownTypeWarning = warnings.find(warning =>
      warning.includes('Unknown attribute type: unknown'),
    );
    expect(unknownTypeWarning).toBeDefined();
  });
});
