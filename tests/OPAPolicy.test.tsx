import { setImmediate } from 'node:timers/promises';
import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render } from 'ink-testing-library';
import Policy from '#src/commands/opa/policy.js';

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
vi.mock('#src/hooks/useApiKeyApi.js', async () => {
  const original = await vi.importActual('#src/hooks/useApiKeyApi.js');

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

const originalExitCode = process.exitCode;
afterEach(() => {
  process.exitCode = originalExitCode;
});

describe('OPA Policy Command', () => {
  it('should render the policy command', async () => {
    const options = {
      serverUrl: 'http://localhost:8181',
      keyAccount: 'testAccount',
      apiKey: 'permit_key_'.concat('a'.repeat(97)),
    };
    vi.mocked(fetch).mockResolvedValueOnce(
      Response.json({
        result: [
          { id: 'policy1', name: 'policyName1' },
          { id: 'policy2', name: 'policyName2' },
        ],
      }),
    );
    const { lastFrame } = render(<Policy options={options} />);
    const frameString = lastFrame()?.toString() ?? '';
    expect(frameString).toMatch(/Loading Token/u);
    await vi.waitFor(() => expect(lastFrame()).toContain('Showing 2 of 2 policies:'));
    expect(lastFrame()).toContain('Listing Policies on Opa Server=http://localhost:8181');
    expect(lastFrame()).toContain('policy1');
    expect(lastFrame()).toContain('policy2');
  });
  it.each([
    ['billing', 2],
    ['zzzzzz', 0],
  ] as const)('filters the selectable list for %s', async (query, count) => {
    vi.mocked(fetch).mockResolvedValueOnce(
      Response.json({ result: [{ id: 'users' }, { id: 'billing.admin' }, { id: 'billing' }] }),
    );
    const { lastFrame, stdin } = render(
      <Policy options={{ serverUrl: 'http://localhost:8181' }} />,
    );
    await vi.waitFor(() => expect(lastFrame()).toContain('Showing 3 of 3 policies:'));
    await setImmediate();
    stdin.write(query);
    await vi.waitFor(() => expect(lastFrame()).toContain(`Showing ${count} of 3 policies:`));
    expect(lastFrame()).not.toContain('users');
    if (count) {
      expect(lastFrame()).toMatch(/billing\s+.*billing\.admin/su);
    } else {
      expect(lastFrame()).not.toContain('billing');
    }
  });
  it.each([
    [403, { message: 'denied' }, 'HTTP 403'],
    [200, { result: null }, 'Invalid OPA policy list'],
  ] as const)('reports invalid policy lists for HTTP %i', async (status, body, reason) => {
    vi.mocked(fetch).mockResolvedValueOnce(Response.json(body, { status }));
    const { lastFrame } = render(<Policy options={{ serverUrl: 'http://localhost:8181' }} />);
    await vi.waitFor(() => expect(lastFrame()).toContain(reason));
    expect(process.exitCode).toBe(1);
  });

  it('should render the policy command with error', async () => {
    const options = {
      serverUrl: 'http://localhost:8181',
      keyAccount: 'testAccount',
    };
    vi.mocked(fetch).mockRejectedValueOnce(new Error('Error'));
    const { lastFrame } = render(<Policy options={options} />);
    const frameString = lastFrame()?.toString() ?? '';
    expect(frameString).toMatch(/Loading Token/u);
    await vi.waitFor(() => expect(lastFrame()).toMatch(/Request failed:/u));
    expect(lastFrame()).toContain('Listing Policies on Opa Server=http://localhost:8181');
  });
});
