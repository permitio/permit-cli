import React from 'react';
import { render } from 'ink-testing-library';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import Copy from '#src/commands/env/copy.js';
import { useEnvironmentApi } from '#src/hooks/useEnvironmentApi.js';
import EnvironmentSelection from '#src/components/EnvironmentSelection.js';
import { TokenType, tokenType } from '#src/lib/auth.js';

import delay from 'delay';
import { useApiKeyApi } from '#src/hooks/useApiKeyApi';

vi.mock('#src/lib/auth.js', () => ({
  browserAuth: vi.fn(),
  authCallbackServer: vi.fn(),
  tokenType: vi.fn(),
  loadRegion: vi.fn(() => Promise.resolve()),
  TokenType: {
    APIToken: 'APIToken',
    Invalid: 'Invalid',
  },
}));

vi.mock('#src/hooks/useEnvironmentApi.js', () => ({
  useEnvironmentApi: vi.fn(() => ({
    copyEnvironment: vi.fn(),
  })),
}));

vi.mock('#src/components/EnvironmentSelection.js', () => ({
  __esModule: true,
  default: vi.fn(),
}));

beforeEach(() => {
  vi.restoreAllMocks();
  vi.spyOn(process, 'exit').mockImplementation(() => undefined as never);
});

vi.mock('#src/hooks/useApiKeyApi', () => ({
  useApiKeyApi: vi.fn(() => ({
    validateApiKeyScope: vi.fn(),
  })),
}));

vi.mock('keytar', () => {
  const demoPermitKey = 'permit_key_'.concat('a'.repeat(97));

  const keytar = {
    setPassword: vi.fn().mockResolvedValue(() => demoPermitKey),
    getPassword: vi.fn().mockResolvedValue(() => demoPermitKey),
    deletePassword: vi.fn().mockResolvedValue(demoPermitKey),
  };
  return { ...keytar, default: keytar };
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('Copy Component', () => {
  it('should handle successful environment copy flow using arguments', async () => {
    vi.mocked(tokenType).mockReturnValue(TokenType.APIToken);

    vi.mocked(useApiKeyApi).mockReturnValue({
      validateApiKeyScope: vi.fn(() =>
        Promise.resolve({
          valid: true,
          scope: {
            project_id: 'proj1',
          },
          error: null,
        }),
      ),
    });

    vi.mocked(useEnvironmentApi).mockReturnValue({
      copyEnvironment: vi.fn(() =>
        Promise.resolve({
          error: null,
        }),
      ),
    });

    EnvironmentSelection.mockImplementation(({ onComplete }) => {
      React.useEffect(() => {
        onComplete(
          { label: 'Org1', value: 'org1' }, // Organisation
          { label: 'Project1', value: 'proj1' }, // Project
          { label: 'Environment1', value: 'env1' }, // Environment
        );
      }, []);
      return null;
    });

    const { lastFrame } = render(
      <Copy
        options={{
          apiKey: 'valid_api_key',
          name: 'NewEnvName',
          description: 'New Env Desc',
          conflictStrategy: 'fail',
        }}
      />,
    );

    await delay(100); // Allow name input
    expect(lastFrame()).toMatch(/Environment copied successfully/u);
  });

  it('should handle invalid API key gracefully', async () => {
    vi.mocked(useApiKeyApi).mockReturnValue({
      validateApiKeyScope: vi.fn(() =>
        Promise.resolve({
          valid: false,
          error: 'Invalid API Key',
        }),
      ),
    });

    vi.mocked(tokenType).mockReturnValue(TokenType.Invalid);

    const { lastFrame } = render(<Copy options={{ apiKey: 'invalid_api_key' }} />);

    await delay(50); // Allow async operations to complete

    expect(lastFrame()).toMatch(/Invalid API Key/u);
    expect(process.exit).toHaveBeenCalledWith(1);
  });

  it('should handle successful environment copy flow using the wizard', async () => {
    vi.mocked(useApiKeyApi).mockReturnValue({
      validateApiKeyScope: vi.fn(() =>
        Promise.resolve({
          valid: true,
          scope: {
            project_id: 'proj1',
          },
          error: null,
        }),
      ),
    });

    vi.mocked(tokenType).mockReturnValue(TokenType.APIToken);

    vi.mocked(useEnvironmentApi).mockReturnValue({
      copyEnvironment: vi.fn(() =>
        Promise.resolve({
          error: null,
        }),
      ),
    });

    vi.mocked(EnvironmentSelection).mockImplementation(({ onComplete }) => {
      React.useEffect(() => {
        onComplete(
          { label: 'Org1', value: 'org1' },
          { label: 'Proj1', value: 'proj1' },
          { label: 'Env1', value: 'env1' },
          'secret',
        );
      }, []);
      return null;
    });

    const { lastFrame, stdin } = render(
      <Copy options={{ apiKey: 'valid_api_key', conflictStrategy: 'fail' }} />,
    );

    await delay(50); // Allow environment selection

    stdin.write('NewEnvName\n'); // Enter new environment name
    await delay(50); // Allow name input
    stdin.write('\r');
    await delay(50);
    stdin.write('NewEnvDescription\n'); // Enter new environment description
    await delay(50); // Allow description input
    stdin.write('\r');
    await delay(50); // Allow name input

    expect(lastFrame()).toMatch(/Environment copied successfully/u);
  });
});
