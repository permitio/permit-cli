import { cleanup, render } from 'ink-testing-library';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { useRolesApi } from '#src/hooks/useRolesApi.js';
import CreateSimpleWizard from '#src/components/policy/CreateSimpleWizard.js';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

function roleApi() {
  let api: ReturnType<typeof useRolesApi>;
  function Roles() {
    api = useRolesApi();
    return null;
  }
  render(<Roles />);
  return api!;
}

async function applySimple() {
  const onComplete = vi.fn();
  const onError = vi.fn();
  const { unmount } = render(
    <CreateSimpleWizard
      presentResources={['document']}
      presentActions={['write']}
      presentRoles={['editor|document:write|document:write']}
      onComplete={onComplete}
      onError={onError}
    />,
  );
  await vi.waitFor(() => {
    expect(onComplete.mock.calls.length + onError.mock.calls.length).toBe(1);
  });
  unmount();
  return { onComplete, onError };
}

describe('simple policy role grants', () => {
  it('reads all pages and preserves unrelated grants on reruns', async () => {
    const role = {
      key: 'editor',
      name: 'Custom title',
      permissions: ['document:editors', 'document:read'],
      extends: ['viewer'],
    };
    const writes: unknown[] = [];
    const pages: string[] = [];
    const actions: Record<string, unknown> = { read: { name: 'Read' } };
    const added: unknown[] = [];
    vi.stubGlobal('fetch', async (request: Request) => {
      const url = new URL(request.url);
      if (request.method === 'GET') {
        if (url.pathname.endsWith('/resources')) {
          return Response.json([{ key: 'document', actions }]);
        }
        const page = url.searchParams.get('page') ?? '1';
        pages.push(page);
        const data = page === '1' ? [{ key: 'other' }] : [role];
        return Response.json({ data, page_count: 2, total_count: 2 });
      }
      const body = await request.json();
      if (url.pathname.includes('/roles')) {
        writes.push({
          method: request.method,
          path: url.pathname.slice(url.pathname.indexOf('/roles')),
          body,
        });
        if (url.pathname.endsWith('/permissions')) {
          role.permissions = [...new Set([...role.permissions, ...body.permissions])];
        }
      }
      if (url.pathname.endsWith('/resources/document/actions')) {
        added.push(body);
        actions[body.key] = body;
      }
      if (url.pathname.endsWith('/resources/document')) {
        expect(body).not.toHaveProperty('actions');
      }
      return Response.json({});
    });
    for (let attempt = 0; attempt < 2; attempt++) {
      const { onError } = await applySimple();
      expect(onError).not.toHaveBeenCalled();
    }
    expect(pages).toEqual(['1', '2', '1', '2']);
    expect(added).toEqual([{ key: 'write', name: 'write' }]);
    expect(writes.length).toBeGreaterThan(0);
    for (const write of writes) {
      expect(write).toEqual({
        method: 'POST',
        path: '/roles/editor/permissions',
        body: { permissions: ['document:write'] },
      });
    }
    expect(role.permissions).toEqual(['document:editors', 'document:read', 'document:write']);
  });

  it.each(['unavailable', 'malformed', 'network', 'incomplete'])(
    'stops before any write on a %s role page',
    async reason => {
      const writes: string[] = [];
      vi.stubGlobal('fetch', (request: Request) => {
        const url = new URL(request.url);
        if (request.method !== 'GET') writes.push(url.pathname);
        if (url.pathname.endsWith('/roles')) {
          if (url.searchParams.get('page') !== '2') {
            return Response.json({ data: [{ key: 'other' }], page_count: 2, total_count: 2 });
          }
          if (reason === 'incomplete') {
            return Response.json({ data: [], page_count: 2, total_count: 2 });
          }
          if (reason === 'network') throw new Error('connection lost');
          if (reason === 'malformed') return Response.json({ data: [null] });
          return Response.json({ detail: 'unavailable' }, { status: 503 });
        }
        return Response.json([]);
      });
      const { onError } = await applySimple();
      expect(onError).toHaveBeenCalledWith(expect.stringContaining('Failed to create policy'));
      expect(writes).toEqual([]);
    },
  );

  it('creates new roles, grants existing roles and skips empty updates', async () => {
    const writes: unknown[] = [];
    vi.stubGlobal('fetch', async (request: Request) => {
      if (request.method === 'GET') {
        return Response.json([{ key: 'editor' }, { key: 'viewer' }]);
      }
      writes.push(await request.json());
      return Response.json({});
    });
    const owner = { key: 'owner', name: 'Owner', permissions: ['document:own'] };
    await roleApi().createBulkRoles([
      owner,
      { key: 'editor', name: 'Editor', permissions: ['document:write'] },
      { key: 'viewer', name: 'Viewer', permissions: [] },
    ]);
    expect(writes).toEqual([owner, { permissions: ['document:write'] }]);
  });

  it('follows unwrapped role pages to the final partial page', async () => {
    const full = Array.from({ length: 100 }, (_, index) => ({ key: String(index) }));
    vi.stubGlobal('fetch', (request: Request) => {
      const page = new URL(request.url).searchParams.get('page');
      return Response.json(page === '1' ? full : [{ key: 'editor' }]);
    });
    const roles = await roleApi().getExistingRoles();
    expect(roles.size).toBe(101);
    expect(roles.has('editor')).toBe(true);
  });

  it.each([403, 409])('handles concurrent role creation status %i', async status => {
    const grants: unknown[] = [];
    vi.stubGlobal('fetch', async (request: Request) => {
      if (request.method === 'GET') return Response.json([]);
      if (new URL(request.url).pathname.endsWith('/roles')) {
        return Response.json({ detail: 'failed' }, { status });
      }
      grants.push(await request.json());
      return Response.json({});
    });
    const pending = roleApi().createBulkRoles([
      { key: 'editor', name: 'Editor', permissions: ['document:write'] },
    ]);
    if (status === 409) {
      await pending;
      expect(grants).toEqual([{ permissions: ['document:write'] }]);
    } else {
      await expect(pending).rejects.toThrow(/create role editor/u);
      expect(grants).toEqual([]);
    }
  });

  it('stops before role assignment when action creation fails', async () => {
    const grants: string[] = [];
    vi.stubGlobal('fetch', (request: Request) => {
      const path = new URL(request.url).pathname;
      if (request.method === 'GET') {
        return Response.json(path.endsWith('/resources') ? [{ key: 'document', actions: {} }] : []);
      }
      if (path.endsWith('/actions')) return Response.json({ detail: 'denied' }, { status: 403 });
      if (path.includes('/roles')) grants.push(path);
      return Response.json({});
    });
    const { onError } = await applySimple();
    expect(onError).toHaveBeenCalledWith(expect.stringContaining('document:write'));
    expect(grants).toEqual([]);
  });

  it('propagates errors when granting permissions', async () => {
    vi.stubGlobal('fetch', (request: Request) =>
      request.method === 'GET'
        ? Response.json([{ key: 'editor' }])
        : Response.json({ detail: 'not allowed' }, { status: 403 }),
    );
    await expect(
      roleApi().createBulkRoles([
        { key: 'editor', name: 'Editor', permissions: ['document:write'] },
      ]),
    ).rejects.toThrow(/editor.*not allowed/u);
  });
});
