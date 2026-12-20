import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render } from 'ink-testing-library';
import Policy from '#src/commands/opa/policy';

globalThis.fetch = vi.fn();
afterEach(cleanup);
vi.mock('keytar', () => {
  const demoPermitKey = 'permit_key_'.concat('a'.repeat(97));
  const keytar = {
    setPassword: vi.fn().mockResolvedValue(demoPermitKey),
    getPassword: vi.fn().mockResolvedValue(demoPermitKey),
    deletePassword: vi.fn().mockResolvedValue(demoPermitKey),
  };
  return { ...keytar, default: keytar };
});
const demoPermitKey = 'permit_key_'.concat('a'.repeat(97));

vi.mock('#src/lib/auth.js', async () => {
  const original = await vi.importActual('#src/lib/auth.js');
  return {
    ...original,
    loadAuthToken: vi.fn(() => demoPermitKey),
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

describe('OPA Policy Command', () => {
  it('should render the policy command', async () => {
    const options = {
      serverUrl: 'http://localhost:8181',
      keyAccount: 'testAccount',
      apiKey: 'permit_key_'.concat('a'.repeat(97)),
    };
    (fetch as any).mockResolvedValueOnce({
      ok: true,
      json: async () => ({
        result: [
          { id: 'policy1', name: 'policyName1' },
          { id: 'policy2', name: 'policyName2' },
        ],
      }),
      status: 200,
    });
    const { lastFrame } = render(<Policy options={options} />);
    const frameString = lastFrame()?.toString() ?? '';
    expect(frameString).toMatch(/Loading Token/u);
    await vi.waitFor(() => expect(lastFrame()).toContain('Showing 2 of 2 policies:'));
    expect(lastFrame()).toContain('Listing Policies on Opa Server=http://localhost:8181');
    expect(lastFrame()).toContain('policy1');
    expect(lastFrame()).toContain('policy2');
  });
  it('should render the policy command with error', async () => {
    const options = {
      serverUrl: 'http://localhost:8181',
      keyAccount: 'testAccount',
    };
    (fetch as any).mockRejectedValueOnce(new Error('Error'));
    const { lastFrame } = render(<Policy options={options} />);
    const frameString = lastFrame()?.toString() ?? '';
    expect(frameString).toMatch(/Loading Token/u);
    await vi.waitFor(() => expect(lastFrame()).toMatch(/Request failed:/u));
    expect(lastFrame()).toContain('Listing Policies on Opa Server=http://localhost:8181');
  });
});
