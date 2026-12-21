import { describe, expect, it } from 'vitest';
import {
  createSafeId,
  createWarningCollector,
  generateProviderBlock,
  hclString,
} from '#src/lib/env/export/utils.js';

describe('HCL export', () => {
  it('assigns distinct identifiers to keys that would otherwise collide', () => {
    const cases = [
      ['invoice-v1'],
      ['invoice_v1'],
      ['invoice.v1'],
      ['invoice!v1'],
      ['é'],
      ['9'],
      ['_9'],
      [''],
      ['__permit_39'],
      ['a__b'],
      ['a', 'b'],
      ['a_b', 'c'],
      ['a', 'b_c'],
    ];
    const names = cases.map(parts => createSafeId(...parts));
    expect(new Set(names).size).toBe(cases.length);
    for (const name of names) expect(name).toMatch(/^[a-zA-Z_][a-zA-Z0-9_-]*$/u);
    expect(createSafeId('document')).toBe('document');
  });

  it('quotes strings without converting literal backslashes, commands or HTML', () => {
    expect(hclString(`C:\\temp\\new "A&B" \${x} %{if y}\n\b\f\\b\\f`)).toBe(
      `"C:\\\\temp\\\\new \\"A&B\\" $\${x} %%{if y}\\n\\u0008\\u000c\\\\b\\\\f"`,
    );
  });

  it('uses the provider schema for the emitted resources and hides the API key', () => {
    const hcl = generateProviderBlock();
    expect(hcl).toContain('version = "= 1.2.0"');
    expect(hcl).toMatch(/sensitive\s*=\s*true/u);
  });

  it('collects warnings', () => {
    const collector = createWarningCollector();
    collector.addWarning('test warning');
    expect(collector.getWarnings()).toContain('test warning');
  });
});
