import { setImmediate } from 'node:timers/promises';
import React from 'react';
import { cleanup, render } from 'ink-testing-library';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import Copy from '#src/commands/env/copy.js';
import { useEnvironmentApi } from '#src/hooks/useEnvironmentApi.js';
import EnvironmentSelection from '#src/components/EnvironmentSelection.js';
import { TokenType, tokenType } from '#src/lib/auth.js';

import { useApiKeyApi } from '#src/hooks/useApiKeyApi';

vi.mock('#src/lib/auth.js', () => ({
  browserAuth: vi.fn(),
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
  cleanup();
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

    await vi.waitFor(() => expect(lastFrame()).toContain('Environment copied successfully'));
    await vi.waitFor(() => expect(process.exit).toHaveBeenCalledWith(0));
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

    const originalExitCode = process.exitCode;
    try {
      const { frames } = render(<Copy options={{ apiKey: 'invalid_api_key' }} />);
      await vi.waitFor(() => expect(process.exitCode).toBe(1));
      expect(frames.join('')).toContain('Invalid API Key');
    } finally {
      process.exitCode = originalExitCode;
    }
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

    const copyEnvironment = vi.fn().mockResolvedValue({ error: null });
    vi.mocked(useEnvironmentApi).mockReturnValue({ copyEnvironment });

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

    // Ink attaches the next input handler in a passive effect after drawing the prompt.
    await vi.waitFor(() => expect(lastFrame()).toContain('Input the new Environment name'));
    await setImmediate();
    stdin.write('NewEnvName');
    await vi.waitFor(() => expect(lastFrame()).toContain('NewEnvName'));
    stdin.write('\r');

    await vi.waitFor(() => expect(lastFrame()).toContain('Input the new Environment Description'));
    await setImmediate();
    stdin.write('NewEnvDescription');
    await vi.waitFor(() => expect(lastFrame()).toContain('NewEnvDescription'));
    stdin.write('\r');

    await vi.waitFor(() => expect(lastFrame()).toContain('Environment copied successfully'));
    await vi.waitFor(() => expect(process.exit).toHaveBeenCalledWith(0));
    expect(copyEnvironment).toHaveBeenCalledExactlyOnceWith('proj1', 'env1', {
      target_env: {
        new: { key: 'NewEnvName', name: 'NewEnvName', description: 'NewEnvDescription' },
      },
      conflict_strategy: 'fail',
    });
  });
});
