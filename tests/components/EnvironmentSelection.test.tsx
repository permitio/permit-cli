import { beforeEach, describe, expect, it, vi } from 'vitest';
import React from 'react';
import { render } from 'ink-testing-library';
import EnvironmentSelection from '#src/components/EnvironmentSelection.js';
import delay from 'delay';

vi.mock('keytar', () => {
  const demoPermitKey = 'permit_key_'.concat('a'.repeat(97));

  const keytar = {
    setPassword: vi.fn().mockResolvedValue(() => demoPermitKey),
    getPassword: vi.fn().mockResolvedValue(() => demoPermitKey),
    deletePassword: vi.fn().mockResolvedValue(demoPermitKey),
  };
  return { ...keytar, default: keytar };
});

vi.mock('#src/lib/api', () => ({
  apiCall: vi.fn(),
}));

vi.mock('#src/hooks/useAuthApi', () => ({
  useAuthApi: () => ({
    authSwitchOrgs: vi.fn().mockResolvedValue({
      headers: {
        getSetCookie: () => ['new-cookie'],
      },
      error: null,
    }),
  }),
}));

vi.mock('#src/hooks/useEnvironmentApi', () => ({
  useEnvironmentApi: () => ({
    getEnvironment: vi.fn().mockResolvedValue({
      data: {
        name: 'Test Env',
        id: 'env1',
        project_id: 'proj1',
      },
    }),
  }),
}));

vi.mock('#src/hooks/useOrganisationApi', () => ({
  useOrganisationApi: () => ({
    getOrg: vi.fn().mockResolvedValue({
      data: {
        name: 'Test Org',
        id: 'org1',
      },
    }),
  }),
}));

vi.mock('#src/hooks/useApiKeyApi', () => ({
  useApiKeyApi: () => ({
    getApiKeyScope: vi.fn().mockResolvedValue({
      data: {
        environment_id: 'env1',
        project_id: 'proj1',
        organization_id: 'org1',
      },
      error: null,
      status: 200,
    }),
    getProjectEnvironmentApiKey: vi.fn().mockResolvedValue({
      data: { secret: 'test-secret' },
      error: null,
    }),
  }),
}));

describe('EnvironmentSelection', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('should handle the where the scope has environment_id and project_id', async () => {
    await delay(100);
    const onComplete = vi.fn();
    const onError = vi.fn();

    render(
      <EnvironmentSelection accessToken="test-token" onComplete={onComplete} onError={onError} />,
    );

    await delay(100);
    expect(onError).not.toHaveBeenCalled();
    expect(onComplete).toHaveBeenCalledWith(
      { label: 'Test Org', value: 'org1' },
      { label: '', value: 'proj1' },
      { label: 'Test Env', value: 'env1' },
      'test-token',
    );
  });
});
