import { setImmediate } from 'node:timers/promises';
import React from 'react';
import { cleanup, render } from 'ink-testing-library';
import { AuthProvider, useAuth } from '#src/components/AuthProvider.js';
import { authCallbackServer, browserAuth, loadAuthToken } from '#src/lib/auth.js';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Text } from 'ink';
import { getMockFetchResponse } from '#tests/utils.js';

const demoPermitKey = 'permit_key_'.concat('a'.repeat(97));

globalThis.fetch = vi.fn();

vi.mock('#src/lib/auth.js', async () => {
  const original = await vi.importActual('#src/lib/auth.js');
  return {
    ...original,
    loadAuthToken: vi.fn(),
    browserAuth: vi.fn(),
    authCallbackServer: vi.fn(),
  };
});

vi.mock('keytar', () => {
  const mockKey = 'permit_key_'.concat('a'.repeat(97));

  const keytar = {
    setPassword: vi.fn().mockResolvedValue(mockKey),
    getPassword: vi.fn().mockResolvedValue(mockKey),
    deletePassword: vi.fn().mockResolvedValue(mockKey),
  };
  return { ...keytar, default: keytar };
});
afterEach(cleanup);

async function selectFirst(
  lastFrame: ReturnType<typeof render>['lastFrame'],
  stdin: ReturnType<typeof render>['stdin'],
  prompt: string,
  option: string,
) {
  await vi.waitFor(() => {
    expect(lastFrame()).toContain(prompt);
    expect(lastFrame()).toContain(option);
  });
  await setImmediate();
  stdin.write('\r');
}

describe('AuthProvider', () => {
  it('should display loading text while loading token', async () => {
    (loadAuthToken as any).mockResolvedValueOnce(new Promise(() => {}));

    const { lastFrame } = render(
      <AuthProvider>
        <Text>Child Component</Text>
      </AuthProvider>,
    );

    expect(lastFrame()).toContain('Loading Token');
  });

  it('should display children when token is loaded successfully', async () => {
    (loadAuthToken as any).mockResolvedValue(demoPermitKey);
    (fetch as any).mockResolvedValueOnce({
      ...getMockFetchResponse(),
      ok: true,
      json: async () => ({
        environment_id: 'env1',
        project_id: 'proj1',
        organization_id: 'org1',
      }),
      status: 200,
    });

    const { lastFrame } = render(
      <AuthProvider>
        <Text>Child Component</Text>
      </AuthProvider>,
    );

    await vi.waitFor(() => expect(lastFrame()).toContain('Child Component'));
  });

  it('should throw an error when useAuth is called outside of AuthProvider', () => {
    const ChildComponent = () => {
      let apiKey: string;
      try {
        const { authToken } = useAuth();
        apiKey = authToken;
      } catch {
        return <Text>useAuth must be used within an AuthProvider</Text>;
      }
      return <Text>{apiKey || 'No token'}</Text>;
    };
    const { lastFrame } = render(<ChildComponent />);
    expect(lastFrame()).toContain('useAuth must be used within an AuthProvider');
  });

  it('should display project if scope is project or greater', async () => {
    (loadAuthToken as any).mockRejectedValue(new Error('Failed to load token'));
    vi.mocked(browserAuth).mockResolvedValue('verifier');
    vi.mocked(authCallbackServer).mockResolvedValue('browser_token');
    (fetch as any)
      .mockResolvedValueOnce({
        ...getMockFetchResponse(),
        ok: true,
        status: 200,
        headers: {
          getSetCookie: () => ['cookie_value'],
        },
        json: async () => ({}),
        error: null,
      })
      .mockResolvedValueOnce({
        ...getMockFetchResponse(),
        ok: true,
        status: 200,
        error: null,
        json: async () => [
          { id: 'org1', name: 'OrganizationReadWithAPIKey 1' },
          { id: 'org2', name: 'OrganizationReadWithAPIKey 2' },
        ],
      })
      .mockResolvedValueOnce({
        ...getMockFetchResponse(),
        ok: true,
        status: 200,
        headers: {
          getSetCookie: () => ['cookie_value'],
        },
        json: async () => ({}),
        error: null,
      })
      .mockResolvedValueOnce({
        ...getMockFetchResponse(),
        ok: true,
        status: 200,
        error: null,
        json: async () => [
          { id: 'proj1', name: 'Project 1' },
          { id: 'proj2', name: 'Project 2' },
        ],
      })
      .mockResolvedValueOnce({
        ...getMockFetchResponse(),
        ok: true,
        status: 200,
        error: null,
        json: async () => ({
          data: [{ id: 'mock-id' }],
        }),
      })
      .mockResolvedValueOnce({
        ...getMockFetchResponse(),
        ok: true,
        status: 200,
        error: null,
        json: async () => ({ id: 'mock-id' }),
      })
      .mockResolvedValueOnce({
        ...getMockFetchResponse(),
        ok: true,
        status: 200,
        error: null,
        json: async () => ({
          secret: 'secret',
          project_id: 'proj_id',
          organization_id: 'organization_id',
        }),
      });
    const { stdin, lastFrame } = render(
      <AuthProvider scope={'project'}>
        <Text>Child Component</Text>
      </AuthProvider>,
    );
    await selectFirst(lastFrame, stdin, 'Select an organization', 'OrganizationReadWithAPIKey 1');
    await selectFirst(lastFrame, stdin, 'Select a project', 'Project 1');
    await vi.waitFor(() => expect(lastFrame()).toContain('Child Component'));
  });

  it('should display project if scope is environment', async () => {
    (loadAuthToken as any).mockRejectedValue(new Error('Failed to load token'));
    vi.mocked(browserAuth).mockResolvedValue('verifier');
    vi.mocked(authCallbackServer).mockResolvedValue('browser_token');

    (fetch as any)
      .mockResolvedValueOnce({
        ...getMockFetchResponse(),
        ok: true,
        status: 200,
        headers: {
          getSetCookie: () => ['cookie_value'],
        },
        json: async () => ({}),
        error: null,
      })
      .mockResolvedValueOnce({
        ...getMockFetchResponse(),
        ok: true,
        status: 200,
        error: null,
        json: async () => [
          { id: 'org1', name: 'OrganizationReadWithAPIKey 1' },
          { id: 'org2', name: 'OrganizationReadWithAPIKey 2' },
        ],
      })
      .mockResolvedValueOnce({
        ...getMockFetchResponse(),
        ok: true,
        status: 200,
        headers: {
          getSetCookie: () => ['cookie_value'],
        },
        json: async () => ({}),
        error: null,
      })
      .mockResolvedValueOnce({
        ...getMockFetchResponse(),
        ok: true,
        status: 200,
        error: null,
        json: async () => [
          { id: 'proj1', name: 'Project 1' },
          { id: 'proj2', name: 'Project 2' },
        ],
      })
      .mockResolvedValueOnce({
        ...getMockFetchResponse(),
        ok: true,
        status: 200,
        error: null,
        json: async () => [
          { id: 'env1', name: 'Env 1' },
          { id: 'env2', name: 'Env 2' },
        ],
      })
      .mockResolvedValueOnce({
        ...getMockFetchResponse(),
        ok: true,
        status: 200,
        error: null,
        json: async () => ({
          secret: 'super-secret',
        }),
      })
      .mockResolvedValueOnce({
        ...getMockFetchResponse(),
        ok: true,
        status: 200,
        error: null,
        json: async () => ({
          data: [{ id: 'mock-id' }],
        }),
      })
      .mockResolvedValueOnce({
        ...getMockFetchResponse(),
        ok: true,
        status: 200,
        error: null,
        json: async () => ({
          secret: 'secret',
          project_id: 'proj_id',
          organization_id: 'organization_id_',
        }),
      });
    const { stdin, lastFrame } = render(
      <AuthProvider scope={'environment'}>
        <Text>Child Component</Text>
      </AuthProvider>,
    );
    await selectFirst(lastFrame, stdin, 'Select an organization', 'OrganizationReadWithAPIKey 1');
    await selectFirst(lastFrame, stdin, 'Select a project', 'Project 1');
    await selectFirst(lastFrame, stdin, 'Select an environment', 'Env 1');
    await vi.waitFor(() => expect(lastFrame()).toContain('Child Component'));
  });
});
