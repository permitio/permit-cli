import { writeInput } from '#tests/utils/writeInput.js';
import { PassThrough } from 'node:stream';
import React from 'react';
import { render as renderInk } from 'ink';
import { cleanup, render } from 'ink-testing-library';
import { afterEach, assert, beforeEach, describe, expect, it, vi } from 'vitest';
import List, { options as listOptions } from '#src/commands/api/users/list.js';
import Assign from '#src/commands/api/users/assign.js';
import Unassign from '#src/commands/api/users/unassign.js';
import SyncUser from '#src/commands/api/sync/user.js';

const demoPermitKey = 'permit_key_'.concat('a'.repeat(97));

globalThis.fetch = vi.fn();
vi.mock('keytar', () => {
  const keytar = {
    setPassword: vi.fn(),
    getPassword: vi.fn(),
    deletePassword: vi.fn(),
  };
  return { ...keytar, default: keytar };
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

vi.mock('#src/lib/auth.js', async () => {
  const original = await vi.importActual('#src/lib/auth.js');
  return {
    ...original,
    loadAuthToken: vi.fn(() => demoPermitKey),
  };
});

const originalExitCode = process.exitCode;

beforeEach(() => {
  vi.mocked(fetch).mockReset();
});

afterEach(() => {
  cleanup();
  process.exitCode = originalExitCode;
});

const member = {
  key: 'alex-key',
  email: 'a@example.org',
  first_name: 'Alex',
  last_name: 'Ray',
  roles: [{ tenant: 'north', role: 'admin' }],
  associated_tenants: [
    {
      tenant: 'north',
      roles: ['admin'],
      resource_instance_roles: [{ resource: 'doc', resource_instance: '42', role: 'reader' }],
    },
    {
      tenant: 'south',
      roles: [],
      resource_instance_roles: [{ resource: 'doc', resource_instance: '42', role: 'writer' }],
    },
  ],
};

const guest = { key: 'guest', roles: [], associated_tenants: [] };

describe('API Users List Command', () => {
  it('keeps the compact table and fetches only the requested page by default', async () => {
    vi.mocked(fetch).mockResolvedValueOnce(
      Response.json({ data: [member], total_count: 5, page_count: 3 }),
    );
    const options = listOptions.parse({ apiKey: demoPermitKey, page: 3, perPage: 2 });
    const { lastFrame } = render(<List options={options} />);
    await vi.waitFor(() =>
      expect(lastFrame()).toContain('Showing 1 items | Page 3 | Total Pages: 3'),
    );
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(fetch).toHaveBeenCalledWith(
      expect.stringMatching(/\/users\?page=3&per_page=2$/u),
      expect.anything(),
    );
    expect(lastFrame()).toMatch(/5 .*alex-ke\.\.\./u);
    expect(lastFrame()).toContain('admin');
    expect(lastFrame()).not.toContain('instance');
    expect(lastFrame()).not.toContain('reader');
  });

  it.each([
    { tenant: undefined, path: 'users' },
    { tenant: 'north', path: 'tenants/north/users' },
  ])(
    'includes resource instance roles and filters on every page of $path',
    async ({ tenant, path }) => {
      vi.mocked(fetch)
        .mockResolvedValueOnce(Response.json({ data: [member], total_count: 2, page_count: 2 }))
        .mockResolvedValueOnce(Response.json({ data: [guest], total_count: 2, page_count: 2 }));
      const options = listOptions.parse({
        apiKey: demoPermitKey,
        page: 2,
        perPage: 1,
        all: true,
        tenant,
        role: 'admin',
        expandKey: true,
        includeResourceInstanceRoles: true,
      });
      const { lastFrame } = render(<List options={options} />);
      await vi.waitFor(() => expect(lastFrame()).toContain('Showing 2 items | All items'));
      expect(fetch).toHaveBeenCalledTimes(2);
      for (const [index, [url]] of vi.mocked(fetch).mock.calls.entries()) {
        const { pathname, searchParams } = new URL(String(url));
        expect(pathname).toBe(`/v2/facts/proj1/env1/${path}`);
        expect(Object.fromEntries(searchParams)).toEqual({
          include_resource_instance_roles: 'true',
          role: 'admin',
          page: String(index + 1),
          per_page: '1',
        });
      }
      expect(lastFrame()).toContain('alex-key');
      expect(lastFrame()?.match(/admin/gu)).toHaveLength(1);
      expect(lastFrame()).toMatch(/north .*reader .*doc:42/u);
      expect(lastFrame()).toMatch(/south .*writer .*doc:42/u);
      expect(lastFrame()).toMatch(/2 .*guest/u);
    },
  );

  it('shows ordinary grants alongside their actual tenants without instance roles', async () => {
    const user = {
      key: 'jay',
      associated_tenants: [
        { tenant: 'a', roles: ['admin'] },
        { tenant: 'b', roles: ['reader'] },
      ],
    };
    vi.mocked(fetch).mockResolvedValueOnce(Response.json({ data: [user], total_count: 1 }));
    const { lastFrame } = render(<List options={listOptions.parse({ apiKey: demoPermitKey })} />);
    await vi.waitFor(() => expect(lastFrame()).toContain('Showing 1 items'));
    expect(lastFrame()).toMatch(/a .*admin/u);
    expect(lastFrame()).toMatch(/b .*reader/u);
  });

  it('keeps tenant roles without deprecated roles or any instance grants', async () => {
    const user = {
      key: 'jane',
      associated_tenants: [{ tenant: 'west', roles: ['manager'] }],
    };
    vi.mocked(fetch).mockResolvedValueOnce(Response.json({ data: [user], total_count: 1 }));
    const options = listOptions.parse({
      apiKey: demoPermitKey,
      includeResourceInstanceRoles: true,
    });
    const { lastFrame } = render(<List options={options} />);
    await vi.waitFor(() => expect(lastFrame()).toMatch(/west .*manager/u));
    expect(lastFrame()).not.toContain('undefined');
  });

  it('fetches a short final page without instance roles when the page count is zero', async () => {
    vi.mocked(fetch)
      .mockResolvedValueOnce(
        Response.json({ data: [member, guest], total_count: 3, page_count: 0 }),
      )
      .mockResolvedValueOnce(
        Response.json({ data: [{ key: 'last', roles: [] }], total_count: 3, page_count: 0 }),
      );
    const options = listOptions.parse({ apiKey: demoPermitKey, all: true, perPage: 2 });
    const { lastFrame } = render(<List options={options} />);
    await vi.waitFor(() =>
      expect(lastFrame()).toContain('Showing 3 items | All items | Total Pages: 2'),
    );
    expect(lastFrame()).toContain('last');
    expect(fetch).toHaveBeenCalledTimes(2);
    expect(lastFrame()).not.toContain('instance');
  });

  it('reports when no users match and stops fetching', async () => {
    vi.mocked(fetch).mockResolvedValueOnce(
      Response.json({ data: [], total_count: 0, page_count: 0 }),
    );
    const options = listOptions.parse({ apiKey: demoPermitKey, all: true });
    const { lastFrame } = render(<List options={options} />);
    await vi.waitFor(() => expect(lastFrame()).toContain('No users found'));
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it.each([
    {
      scenario: 'HTTP failure',
      reply: () => new Response('Failed to fetch users', { status: 500 }),
    },
    { scenario: 'repeated user', reply: () => Response.json({ data: [member], total_count: 2 }) },
    { scenario: 'changed count', reply: () => Response.json({ data: [guest], total_count: 1 }) },
    { scenario: 'invalid payload', reply: () => Response.json({ data: null, total_count: 2 }) },
    { scenario: 'incomplete list', reply: () => Response.json({ data: [], total_count: 2 }) },
  ])('reports a page two $scenario without presenting partial results', async ({ reply }) => {
    vi.mocked(fetch)
      .mockResolvedValueOnce(Response.json({ data: [member], total_count: 2, page_count: 2 }))
      .mockResolvedValueOnce(reply());
    const options = listOptions.parse({ apiKey: demoPermitKey, all: true, perPage: 1 });
    const { lastFrame } = render(<List options={options} />);
    await vi.waitFor(() => expect(lastFrame()).toMatch(/Error: .*page 2/u));
    expect(lastFrame()).not.toContain('All items');
    expect(process.exitCode).toBe(1);
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it.each([{ page: 0 }, { perPage: 101 }, { perPage: 0 }, { page: 1.5 }])(
    'rejects invalid pagination %j',
    input => {
      expect(listOptions.safeParse(input).success).toBe(false);
    },
  );
});

describe('API Users Commands', () => {
  describe('Sync User Command', () => {
    const options = {
      apiKey: demoPermitKey,
      key: 'user1',
      attributes: ['team:finance'],
      roles: ['tenant1/admin'],
    };

    it('syncs supplied roles once without requiring a terminal or listing roles', async () => {
      vi.mocked(fetch).mockResolvedValueOnce(Response.json({ key: options.key }, { status: 201 }));
      const stdout = new PassThrough();
      let output = '';
      stdout.setEncoding('utf8').on('data', (chunk: string) => {
        output += chunk;
      });
      const app = renderInk(<SyncUser options={options} />, {
        stdin: new PassThrough(),
        stdout,
        debug: true,
        patchConsole: false,
      });
      try {
        await vi.waitFor(() => expect(output).toContain('User Synced Successfully'));
        expect(fetch).toHaveBeenCalledTimes(1);
        const request = vi.mocked(fetch).mock.calls[0]?.[0];
        assert.instanceOf(request, Request);
        expect(request.method).toBe('PUT');
        expect(new URL(request.url).pathname).toBe('/v2/facts/proj1/env1/users/user1');
        expect(await request.json()).toEqual({
          key: 'user1',
          attributes: { team: 'finance' },
          role_assignments: [{ tenant: 'tenant1', role: 'admin' }],
        });
        expect(process.exitCode).toBe(originalExitCode);
      } finally {
        app.unmount();
        app.cleanup();
      }
    });

    it('still prompts for a role when none is supplied', async () => {
      vi.mocked(fetch)
        .mockResolvedValueOnce(Response.json([{ key: 'reader' }]))
        .mockResolvedValueOnce(Response.json({ key: options.key }, { status: 201 }));
      const { lastFrame, stdin } = render(
        <SyncUser options={{ apiKey: demoPermitKey, key: options.key }} />,
      );
      await vi.waitFor(() => expect(lastFrame()).toContain('reader'));
      expect(fetch).toHaveBeenCalledTimes(1);
      await writeInput(stdin, '\r');
      await vi.waitFor(() => expect(lastFrame()).toContain('User Synced Successfully'));
      expect(lastFrame()).toContain('reader');
      expect(fetch).toHaveBeenCalledTimes(2);
    });

    it('exits with a failure when the API rejects a sync', async () => {
      vi.mocked(fetch).mockResolvedValueOnce(
        Response.json({ message: 'No such tenant' }, { status: 404 }),
      );
      const { lastFrame } = render(<SyncUser options={options} />);
      await vi.waitFor(() => {
        expect(lastFrame()).toContain('No such tenant');
        expect(process.exitCode).toBe(1);
      });
      expect(fetch).toHaveBeenCalledTimes(1);
    });
  });

  describe('Assign Role Command', () => {
    it('should assign role successfully', async () => {
      (fetch as any).mockResolvedValue({
        ok: true,
        json: async () => ({
          success: true,
          data: {
            user: 'user1',
            role: 'admin',
            tenant: 'tenant1',
          },
        }),
      });

      const options = {
        apiKey: demoPermitKey,
        user: 'user1',
        role: 'admin',
        tenant: 'tenant1',
      };

      const { lastFrame } = render(<Assign options={options} />);
      expect(lastFrame()?.toString()).toMatch(/Loading Token/u);

      await vi.waitFor(() => expect(lastFrame()).toMatch(/completed successfully/u));
    });
  });

  describe('Unassign Role Command', () => {
    const options = {
      apiKey: demoPermitKey,
      user: 'user1',
      role: 'admin',
      tenant: 'tenant1',
    };

    it('accepts the empty 204 returned after a successful unassignment', async () => {
      vi.mocked(fetch).mockResolvedValueOnce(new Response(null, { status: 204 }));
      const { lastFrame } = render(<Unassign options={options} />);
      expect(lastFrame()?.toString()).toMatch(/Loading Token/u);

      await vi.waitFor(() => expect(lastFrame()).toMatch(/completed successfully/u));
      expect(lastFrame()).not.toContain('{}');
      expect(process.exitCode).toBe(originalExitCode);
      expect(fetch).toHaveBeenCalledTimes(1);
      expect(fetch).toHaveBeenCalledWith(
        expect.stringMatching(/\/role_assignments$/u),
        expect.objectContaining({ method: 'DELETE' }),
      );
    });

    it('exits with a failure if the grant does not exist', async () => {
      vi.mocked(fetch).mockResolvedValueOnce(new Response('Grant not found', { status: 404 }));
      const { lastFrame } = render(<Unassign options={options} />);
      await vi.waitFor(() => expect(lastFrame()).toContain('Grant not found'));
      expect(process.exitCode).toBe(1);
    });
  });
});
