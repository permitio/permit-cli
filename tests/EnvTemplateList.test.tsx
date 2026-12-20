import React from 'react';
import { render } from 'ink-testing-library';
import List from '#src/commands/env/template/list.js';
import { describe, expect, it, vi } from 'vitest';
import delay from 'delay';

const demoPermitKey = 'permit_key_'.concat('a'.repeat(97));
vi.mock('keytar', () => {
  const mockKey = 'permit_key_'.concat('a'.repeat(97));
  const keytar = {
    setPassword: vi.fn().mockResolvedValue(mockKey),
    getPassword: vi.fn().mockResolvedValue(mockKey),
    deletePassword: vi.fn().mockResolvedValue(mockKey),
  };
  return { ...keytar, default: keytar };
});

vi.mock('#src/lib/auth.js', async () => {
  const original = await vi.importActual('#src/lib/auth.js');
  return {
    ...original,
    loadAuthToken: vi.fn(() => demoPermitKey),
  };
});

vi.mock('#src/hooks/useEnvironmentApi.js', () => ({
  useEnvironmentApi: vi.fn(),
}));

vi.mock('#src/hooks/useApiKeyApi', async () => {
  const original = await vi.importActual('#src/hooks/useApiKeyApi');

  return {
    ...original,
    useApiKeyApi: () => ({
      getApiKeyScope: vi.fn().mockResolvedValue({
        response: {
          environment_id: 'env1',
          project_id: 'proj1',
          organization_id: 'org1',
        },
        error: null,
        status: 200,
      }),
      getProjectEnvironmentApiKey: vi.fn().mockResolvedValue({
        response: { secret: 'test-secret' },
        error: null,
      }),
      validateApiKeyScope: vi.fn().mockResolvedValue({
        valid: true,
        scope: {
          environment_id: 'env1',
          project_id: 'proj1',
          organization_id: 'org1',
        },
        error: null,
      }),
    }),
  };
});

describe('Apply Command', () => {
  it('Should display the values', async () => {
    const { stdout } = render(<List options={{ apiKey: demoPermitKey }}></List>);
    await delay(50);
    expect(stdout.lastFrame()).contains('Templates List');
    expect(stdout.lastFrame()).contains('• fga-tradeoffs');
    expect(stdout.lastFrame()).contains('• mesa-verde-banking-demo');
  });
});
