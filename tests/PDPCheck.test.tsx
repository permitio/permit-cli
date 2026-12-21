import React from 'react';
import { cleanup, render } from 'ink-testing-library';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import Check from '#src/commands/pdp/check.js';
import { useApiKeyApi } from '#src/hooks/useApiKeyApi.js';

const demoPermitKey = 'permit_key_'.concat('a'.repeat(97));

globalThis.fetch = vi.fn();
vi.mock('keytar', () => {
  const mockKey = 'permit_key_'.concat('a'.repeat(97));
  const keytar = {
    setPassword: vi.fn(),
    getPassword: vi.fn().mockResolvedValue(mockKey),
    deletePassword: vi.fn(),
  };
  return { ...keytar, default: keytar };
});

vi.mock('#src/hooks/useApiKeyApi.js', () => ({
  useApiKeyApi: vi.fn(() => ({
    validateApiKeyScope: vi.fn(),
  })),
}));

vi.mock('#src/lib/auth.js', async () => {
  const original = await vi.importActual('#src/lib/auth.js');
  return {
    ...original,
    loadAuthToken: vi.fn(() => demoPermitKey),
  };
});

const originalExitCode = process.exitCode;
afterEach(() => {
  process.exitCode = originalExitCode;
});

describe('PDP Check Component', () => {
  beforeEach(() => {
    vi.clearAllMocks(); // Ensure all mocks are cleared before each test
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks(); // Restore all mocked modules after each test
  });

  it('should render with the given options and allow access', async () => {
    vi.mocked(fetch).mockResolvedValueOnce(Response.json({ allow: true }));

    vi.mocked(useApiKeyApi).mockReturnValue({
      validateApiKeyScope: vi.fn(() =>
        Promise.resolve({
          valid: true,
          scope: {
            project_id: 'proj1',
            environment_id: 'proj1',
          },
          error: null,
        }),
      ),
    });

    const options = {
      user: 'testUser',
      resource: 'testResource',
      action: 'testAction',
      tenant: 'testTenant',
      keyAccount: 'testKeyAccount',
      demoPermitKey,
    };

    const { lastFrame } = render(<Check options={options} />);
    const frameString = lastFrame()?.toString() ?? '';
    expect(frameString).toMatch(/Loading Token/u);
    await vi.waitFor(() => expect(lastFrame()).toContain('ALLOWED'));
    expect(lastFrame()).toContain(
      `Checking user="testUser" action="testAction" resource="testResource" at tenant="testTenant"`,
    );
  });

  it('should render with the given options and deny access', async () => {
    vi.mocked(fetch).mockResolvedValueOnce(Response.json({ allow: false }));

    vi.mocked(useApiKeyApi).mockReturnValue({
      validateApiKeyScope: vi.fn(() =>
        Promise.resolve({
          valid: true,
          scope: {
            project_id: 'proj1',
            environment_id: 'proj1',
          },
          error: null,
        }),
      ),
    });

    const options = {
      user: 'testUser',
      resource: 'testResource',
      action: 'testAction',
      tenant: 'testTenant',
      demoPermitKey,
      keyAccount: 'testKeyAccount',
    };

    const { lastFrame } = render(<Check options={options} />);
    const frameString = lastFrame()?.toString() ?? '';
    expect(frameString).toMatch(/Loading Token/u);
    await vi.waitFor(() => expect(lastFrame()).toContain('DENIED'));
    expect(lastFrame()).toContain(
      `Checking user="testUser" action="testAction" resource="testResource" at tenant="testTenant"`,
    );
  });

  it.each([
    ['forbidden', Response.json('Forbidden', { status: 403 }), 'Forbidden'],
    ['empty error', new Response(null, { status: 503 }), 'HTTP 503'],
    ['no content', new Response(null, { status: 204 }), 'Missing or invalid PDP decision'],
    ['empty body', new Response(null), 'Missing or invalid PDP decision'],
    ['invalid decision', Response.json({ allow: 'false' }), 'Missing or invalid PDP decision'],
  ] as const)('reports a %s response', async (_scenario, response, message) => {
    vi.mocked(fetch).mockResolvedValueOnce(response);

    vi.mocked(useApiKeyApi).mockReturnValue({
      validateApiKeyScope: vi.fn(() =>
        Promise.resolve({
          valid: true,
          scope: {
            project_id: 'proj1',
            environment_id: 'proj1',
          },
          error: null,
        }),
      ),
    });

    const options = {
      user: 'testUser',
      resource: 'testResource',
      action: 'testAction',
      tenant: 'testTenant',
      keyAccount: 'testKeyAccount',
      demoPermitKey,
    };

    const { lastFrame } = render(<Check options={options} />);
    const frameString = lastFrame()?.toString() ?? '';
    expect(frameString).toMatch(/Loading Token/u);
    await vi.waitFor(() => expect(lastFrame()).toContain(`Request failed: ${message}`));
    expect(lastFrame()).not.toMatch(/ALLOWED|DENIED/u);
    expect(process.exitCode).toBe(1);
    expect(lastFrame()).toContain(
      `Checking user="testUser" action="testAction" resource="testResource" at tenant="testTenant"`,
    );
  });

  it('sends attributes separately from identity and preserves the full instance key', async () => {
    vi.mocked(fetch).mockResolvedValueOnce(Response.json({ allow: true }));

    vi.mocked(useApiKeyApi).mockReturnValue({
      validateApiKeyScope: vi.fn(() =>
        Promise.resolve({
          valid: true,
          scope: {
            project_id: 'proj1',
            environment_id: 'proj1',
          },
          error: null,
        }),
      ),
    });

    const options = {
      user: 'testUser',
      resource: 'testResourceType:part:key',
      userAttributes: 'key:alternate,age:29',
      resourceAttributes: 'public:true',
      action: 'testAction',
      tenant: 'testTenant',
      keyAccount: 'testKeyAccount',
      demoPermitKey,
    };

    const { lastFrame } = render(<Check options={options} />);
    const frameString = lastFrame()?.toString() ?? '';
    expect(frameString).toMatch(/Loading Token/u);
    await vi.waitFor(() => expect(lastFrame()).toContain('ALLOWED'));

    const frame = lastFrame()?.replaceAll(/\s+/gu, ' ');
    expect(frame).toContain('with attributes=key:alternate,age:29');
    expect(frame).toContain('with attributes=public:true at tenant=');
    expect(frame).not.toContain('&&');
    const [[request]] = vi.mocked(fetch).mock.calls;
    expect(await (request as Request).json()).toMatchObject({
      user: { key: 'testUser', attributes: { key: 'alternate', age: 29 } },
      resource: { type: 'testResourceType', key: 'part:key', attributes: { public: true } },
    });
  });
});
