import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import React from 'react';
import { cleanup, render } from 'ink-testing-library';
import { ExportContent } from '#src/components/export/ExportContent.js';
import { mockResources, mockValidateApiKeyScope } from '#tests/export/mocks/permit.js';
import { mockUseAuth } from '#tests/export/mocks/hooks';

vi.mock('#src/hooks/useApiKeyApi', () => ({
  useApiKeyApi: () => ({ validateApiKeyScope: mockValidateApiKeyScope }),
}));

vi.mock('#src/components/AuthProvider', () => ({
  useAuth: () => mockUseAuth(),
}));

describe('ExportContent', () => {
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('handles successful export to console', async () => {
    vi.stubGlobal('fetch', (request: Request) => {
      const { pathname } = new URL(request.url);
      if (pathname.endsWith('/resources')) {
        return Response.json([{ ...mockResources[0], id: 'res' }]);
      }
      if (pathname.endsWith('/resources/__user')) return Response.json({ key: '__user' });
      return Response.json([]);
    });
    const { lastFrame } = render(<ExportContent options={{ key: 'test-key' }} />);
    await vi.waitFor(() => {
      expect(lastFrame()).toContain('Export completed successfully!');
      expect(lastFrame()).not.toContain('Warnings during export');
      expect(lastFrame()).toContain('resource "permitio_resource" "document"');
    });
  });

  it('reports an incomplete scope once without logging the exception', async () => {
    mockValidateApiKeyScope.mockResolvedValueOnce({
      valid: true,
      scope: { project_id: 'proj-123' },
    });
    const logError = vi.spyOn(console, 'error').mockImplementation(() => {});
    const { lastFrame } = render(<ExportContent options={{ key: 'test-key' }} />);
    await vi.waitFor(() => expect(lastFrame()).toContain('Select a project'));
    expect(lastFrame()?.match(/Failed to export configuration/gu)).toHaveLength(1);
    expect(logError).not.toHaveBeenCalled();
  });

  it('handles validation errors', async () => {
    mockValidateApiKeyScope.mockResolvedValueOnce({
      valid: false,
      error: 'Invalid API key',
    });
    const { lastFrame } = render(<ExportContent options={{ key: 'invalid-key' }} />);
    await vi.waitFor(() => {
      expect(lastFrame()).toContain('Invalid API key');
    });
  });
});
