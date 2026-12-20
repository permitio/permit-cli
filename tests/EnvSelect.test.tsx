import React from 'react';
import { render } from 'ink-testing-library';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import Select from '#src/commands/env/select.js';

import EnvironmentSelection from '#src/components/EnvironmentSelection.js';
import { saveAuthToken } from '#src/lib/auth.js';
import delay from 'delay';
import SelectComponent from '#src/components/env/SelectComponent';

const demoPermitKey = 'permit_key_'.concat('a'.repeat(97));

vi.mock('#src/components/AuthProvider.tsx', async () => {
  const original = await vi.importActual('#src/components/AuthProvider.tsx');
  return {
    ...original,
    useAuth: () => ({
      authToken: demoPermitKey,
    }),
  };
});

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

vi.mock('#src/commands/login.js', () => ({
  __esModule: true,
  default: vi.fn(),
}));

vi.mock('#src/components/EnvironmentSelection.js', () => ({
  __esModule: true,
  default: vi.fn(),
}));

vi.mock('#src/lib/auth.js', () => ({
  saveAuthToken: vi.fn(),
  loadRegion: vi.fn(() => Promise.resolve()),
}));

beforeEach(() => {
  vi.restoreAllMocks();
  vi.spyOn(process, 'exit').mockImplementation(() => undefined as never);
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('Select Component', () => {
  it('should display loading state initially', async () => {
    const { lastFrame } = render(<SelectComponent />);
    expect(lastFrame()).toMatch(/Loading your environment/u);
  });

  it('should handle environment selection successfully', async () => {
    // Mock saveAuthToken
    vi.mocked(saveAuthToken).mockResolvedValueOnce();

    // Mock EnvironmentSelection component
    vi.mocked(EnvironmentSelection).mockImplementation(({ onComplete }) => {
      React.useEffect(() => {
        onComplete(
          { label: 'Org1', value: 'org1' },
          { label: 'Proj1', value: 'proj1' },
          { label: 'Env1', value: 'env1' },
          'secret_token',
        );
      }, []);
      return null;
    });

    const { lastFrame } = render(<Select options={{ apiKey: 'valid_api_key' }} />);

    await delay(100); // Allow async operations to complete

    expect(lastFrame()).toMatch(/Environment: Env1 selected successfully/u);
  });
  it('should handle environment selection failure', async () => {
    // Mock saveAuthToken
    vi.mocked(saveAuthToken).mockRejectedValueOnce('Failed to save token');

    // Mock EnvironmentSelection component
    vi.mocked(EnvironmentSelection).mockImplementation(({ onComplete }) => {
      React.useEffect(() => {
        onComplete(
          { label: 'Org1', value: 'org1' },
          { label: 'Proj1', value: 'proj1' },
          { label: 'Env1', value: 'env1' },
          'secret_token',
        );
      }, []);
      return null;
    });

    const { lastFrame } = render(<SelectComponent />);

    await delay(100); // Allow async operations to complete

    expect(lastFrame()).toMatch(/Failed to save token/u);
    expect(process.exit).toHaveBeenCalledWith(1);
  });

  it('handle complete environment selection process', async () => {
    vi.mocked(saveAuthToken).mockResolvedValueOnce();
    vi.mocked(EnvironmentSelection).mockImplementation(({ onComplete }) => {
      React.useEffect(() => {
        onComplete(
          { label: 'Org1', value: 'org1' },
          { label: 'Proj1', value: 'proj1' },
          { label: 'Env1', value: 'env1' },
          'secret_token',
        );
      }, []);
      return null;
    });
    const { lastFrame } = render(<SelectComponent />);
    await delay(100); // Allow async operations to complete
    expect(lastFrame()).toMatch(/Environment: Env1 selected successfully/u);
  });
});
