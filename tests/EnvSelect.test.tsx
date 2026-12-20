import React from 'react';
import { cleanup, render } from 'ink-testing-library';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import Select from '#src/commands/env/select.js';

import EnvironmentSelection from '#src/components/EnvironmentSelection.js';
import { saveAuthToken } from '#src/lib/auth.js';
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

function selectEnvironment() {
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
}

beforeEach(() => {
  vi.mocked(saveAuthToken).mockReset();
  vi.mocked(EnvironmentSelection).mockReset();
  vi.spyOn(process, 'exit').mockImplementation(() => undefined as never);
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe('Select Component', () => {
  it('should display loading state initially', async () => {
    const { lastFrame } = render(<SelectComponent />);
    expect(lastFrame()).toMatch(/Loading your environment/u);
  });

  it('should handle environment selection successfully', async () => {
    selectEnvironment();
    vi.mocked(saveAuthToken).mockResolvedValueOnce();
    const { lastFrame } = render(<Select options={{ apiKey: 'valid_api_key' }} />);

    await vi.waitFor(() =>
      expect(lastFrame()).toContain('Environment: Env1 selected successfully'),
    );
    await vi.waitFor(() => expect(process.exit).toHaveBeenCalledWith(0));
    expect(saveAuthToken).toHaveBeenCalledWith('secret_token');
  });

  it('should handle environment selection failure', async () => {
    selectEnvironment();
    vi.mocked(saveAuthToken).mockRejectedValueOnce(new Error('Failed to save token'));
    const { lastFrame } = render(<SelectComponent />);

    await vi.waitFor(() => {
      expect(lastFrame()).toContain('Failed to save token');
      expect(lastFrame()).not.toContain('selected successfully');
      expect(process.exit).toHaveBeenCalledWith(1);
    });
  });

  it('handles the complete environment selection process', async () => {
    selectEnvironment();
    vi.mocked(saveAuthToken).mockResolvedValueOnce();
    const { lastFrame } = render(<SelectComponent />);

    await vi.waitFor(() =>
      expect(lastFrame()).toContain('Environment: Env1 selected successfully'),
    );
    await vi.waitFor(() => expect(process.exit).toHaveBeenCalledWith(0));
    expect(saveAuthToken).toHaveBeenCalledExactlyOnceWith('secret_token');
  });
});
