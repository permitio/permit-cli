import { beforeEach, describe, expect, it, vi } from 'vitest';
import React from 'react';
import { render } from 'ink-testing-library';
import { ExportContent } from '#src/components/export/ExportContent.js';
import { getMockPermit, mockValidateApiKeyScope } from '#tests/export/mocks/permit.js';
import { mockUseAuth } from '#tests/export/mocks/hooks';

vi.mock('permitio', () => ({
  Permit: vi.fn(
    // oxlint-disable-next-line typescript/no-extraneous-class -- Vitest needs a constructible SDK mock.
    class PermitClient {
      constructor() {
        Object.assign(this, getMockPermit());
      }
    },
  ),
}));

vi.mock('#src/hooks/useApiKeyApi', () => ({
  useApiKeyApi: () => ({ validateApiKeyScope: mockValidateApiKeyScope }),
}));

vi.mock('#src/components/AuthProvider', () => ({
  useAuth: () => mockUseAuth(),
}));

describe('ExportContent', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('handles successful export to console', async () => {
    const { lastFrame } = render(<ExportContent options={{ apiKey: 'test-key' }} />);
    await vi.waitFor(() => {
      expect(lastFrame()).toContain('Export completed successfully!');
    });
  });

  it('handles validation errors', async () => {
    mockValidateApiKeyScope.mockResolvedValueOnce({
      valid: false,
      error: 'Invalid API key',
    });
    const { lastFrame } = render(<ExportContent options={{ apiKey: 'invalid-key' }} />);
    await vi.waitFor(() => {
      expect(lastFrame()).toContain('Invalid API key');
    });
  });
});
