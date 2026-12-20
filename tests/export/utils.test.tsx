import { describe, expect, it } from 'vitest';
import { createSafeId, createWarningCollector } from '#src/lib/env/export/utils.js';

describe('Export Utils', () => {
  describe('createSafeId', () => {
    it('creates safe identifier', () => {
      expect(createSafeId('test-id')).toBe('test_id');
    });
  });

  describe('createWarningCollector', () => {
    it('collects warnings', () => {
      const collector = createWarningCollector();
      collector.addWarning('test warning');
      expect(collector.getWarnings()).toContain('test warning');
    });
  });
});
