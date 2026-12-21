import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createElement } from 'react';
import { cleanup, render } from 'ink-testing-library';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { useOpenapiProcessor } from '#src/hooks/openapi/useOpenapiProcessor.js';

vi.mock('#src/components/AuthProvider.js', () => ({ useAuth: () => ({}) }));

const rolePath = '/resources/document/roles/editor';
const operation = {
  'x-permit-role': ['editor', 'editor'],
  'x-permit-resource-role': 'editor',
  'x-permit-action': 'write',
  responses: { 200: { description: 'OK' } },
};

async function apply(extra: Record<string, unknown> = {}) {
  const folder = mkdtempSync(join(tmpdir(), 'permit-roles-'));
  const inputPath = join(folder, 'api.json');
  const setError = vi.fn();
  const setStatus = vi.fn();
  let processSpec: () => Promise<void>;
  function Processor() {
    ({ processSpec } = useOpenapiProcessor({
      inputPath,
      setProgress: vi.fn(),
      setError,
      setStatus,
      setProcessingDone: vi.fn(),
    }));
    return null;
  }
  try {
    writeFileSync(
      inputPath,
      JSON.stringify({
        openapi: '3.0.0',
        info: { title: 'Documents', version: '1.0' },
        paths: {
          '/documents': {
            'x-permit-resource': 'Document',
            post: operation,
            put: operation,
            ...extra,
          },
        },
      }),
    );
    const { unmount } = render(createElement(Processor));
    await processSpec!();
    unmount();
    return { setError, setStatus };
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
}

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('OpenAPI role grants', () => {
  it.each(['PATCH', 'POST', 'action'])(
    'stops before granting permissions or touching proxy mappings after a failed %s',
    async failure => {
      const writes: string[] = [];
      vi.stubGlobal('fetch', (request: Request) => {
        const path = new URL(request.url).pathname;
        if (request.method === 'GET') {
          if (path.endsWith('/resources') && failure !== 'POST') {
            return Response.json([{ key: 'document' }]);
          }
          if (path.endsWith(rolePath)) return Response.json({ key: 'editor' });
          return Response.json([]);
        }
        if (path.endsWith('/actions')) {
          if (failure === 'action') return new Response(null, { status: 503 });
        } else if (path.endsWith('/resources/document') || path.endsWith('/resources')) {
          if (failure !== 'action') return Response.json({ detail: 'denied' }, { status: 403 });
        } else {
          writes.push(path);
        }
        return Response.json({});
      });
      const { setError, setStatus } = await apply();
      expect(writes).toEqual([]);
      expect(setStatus).toHaveBeenCalledWith('error');
      expect(setError).toHaveBeenCalledWith(
        expect.stringContaining(failure === 'action' ? '503' : 'denied'),
      );
    },
  );

  it('reads resource pages before writing and keeps actions that already exist', async () => {
    const writes: string[] = [];
    vi.stubGlobal('fetch', (request: Request) => {
      const { pathname: path, searchParams } = new URL(request.url);
      if (request.method === 'GET') {
        if (path.endsWith('/resources')) {
          const row =
            searchParams.get('page') === '2'
              ? { key: 'document', actions: { write: { name: 'Write' } } }
              : { key: 'other' };
          return Response.json({ data: [row], total_count: 2, page_count: 2 });
        }
        if (path.endsWith(rolePath)) return Response.json({ key: 'editor' });
        if (path.endsWith('/proxy_configs/openapi')) return new Response(null, { status: 404 });
        return Response.json([]);
      }
      if (path.endsWith('/resources') || path.endsWith('/actions')) writes.push(path);
      return Response.json({});
    });
    const { setStatus } = await apply();
    expect(setStatus).toHaveBeenCalledWith('success');
    expect(writes).toEqual([]);
  });

  it('reports a refused proxy update without deleting the working configuration', async () => {
    const writes: string[] = [];
    vi.stubGlobal('fetch', (request: Request) => {
      const path = new URL(request.url).pathname;
      if (request.method === 'GET') {
        if (path.endsWith(rolePath)) return Response.json({ key: 'editor' });
        if (path.endsWith('/proxy_configs/openapi')) {
          return Response.json({
            key: 'openapi',
            name: 'OpenAPI Generated Mappings',
            mapping_rules: [{ url: '/documents', http_method: 'post' }],
          });
        }
        return Response.json([]);
      }
      if (path.includes('/proxy_configs')) {
        writes.push(request.method);
        return new Response(null, { status: 403 });
      }
      return Response.json({});
    });
    const { setError, setStatus } = await apply();
    expect(writes).toEqual(['PATCH']);
    expect(setStatus).toHaveBeenCalledWith('error');
    expect(setError).toHaveBeenCalledWith(expect.stringContaining('403'));
  });

  it.each(['endpoint', 'relation', 'success'])(
    'verifies referenced resources and their relation before mapping a spec (%s)',
    async outcome => {
      const events: string[] = [];
      const relation = { subject_resource: 'Folder', object_resource: 'Document', key: 'parent' };
      vi.stubGlobal('fetch', async (request: Request) => {
        const path = new URL(request.url).pathname;
        if (request.method === 'GET') {
          if (path.endsWith('/resources')) return Response.json([{ key: 'document' }]);
          if (path.endsWith(rolePath)) return Response.json({ key: 'editor' });
          if (path.endsWith('/proxy_configs/openapi')) return new Response(null, { status: 404 });
          return Response.json([]);
        }
        if (path.endsWith('/resources')) {
          const resource = await request.json();
          events.push(resource.key);
          if (outcome === 'endpoint') return new Response(null, { status: 403 });
        }
        if (path.endsWith('/resources/document/relations')) {
          const body = await request.json();
          events.push(body.subject_resource);
          if (outcome === 'relation') return new Response(null, { status: 500 });
        }
        if (path.endsWith('/proxy_configs')) events.push('proxy');
        return Response.json({});
      });
      const { setStatus } = await apply({
        'x-permit-relation': relation,
        post: { ...operation, 'x-permit-relation': relation },
      });
      expect(setStatus).toHaveBeenCalledWith(outcome === 'success' ? 'success' : 'error');
      const expected = ['folder'];
      if (outcome !== 'endpoint') expected.push('folder');
      if (outcome === 'success') expected.push('proxy');
      expect(events).toEqual(expected);
    },
  );

  it('preserves groups, actions and inheritance for both scopes on reruns', async () => {
    const writes: unknown[] = [];
    const inheritance = ['viewer'];
    const tenant = {
      key: 'editor',
      permissions: ['document:editors', 'document:read'],
      extends: inheritance,
    };
    const resource = { key: 'editor', permissions: ['editors', 'read'], extends: inheritance };
    vi.stubGlobal('fetch', async (request: Request) => {
      const path = new URL(request.url).pathname;
      if (request.method === 'GET') {
        if (path.endsWith('/proxy_configs/openapi')) return new Response(null, { status: 404 });
        if (path.endsWith('/resources')) return Response.json([{ key: 'document' }]);
        if (path.endsWith(rolePath)) return Response.json(resource);
        if (path.endsWith('/roles')) return Response.json([tenant]);
        if (path.endsWith('/roles/editor')) return Response.json(tenant);
      }
      if (path.endsWith('/resources/document/roles')) {
        return Response.json({ detail: 'already exists' }, { status: 409 });
      }
      if (path.includes('/roles/')) {
        const body = await request.json();
        const target = path.includes('/resources/') ? resource : tenant;
        writes.push({
          method: request.method,
          path: path.slice(path.indexOf(target === resource ? '/resources/' : '/roles/')),
          body,
        });
        if (request.method === 'POST' && path.endsWith('/permissions')) {
          for (const permission of body.permissions) {
            if (!target.permissions.includes(permission)) target.permissions.push(permission);
          }
        }
        return Response.json(target);
      }
      return Response.json({});
    });

    for (let attempt = 0; attempt < 2; attempt++) {
      const { setError, setStatus } = await apply();
      expect(setError).not.toHaveBeenCalled();
      expect(setStatus).toHaveBeenCalledWith('success');
    }
    expect(writes).toContainEqual({
      method: 'POST',
      path: '/roles/editor/permissions',
      body: { permissions: ['document:write'] },
    });
    expect(writes).toContainEqual({
      method: 'POST',
      path: `${rolePath}/permissions`,
      body: { permissions: ['write'] },
    });
    expect(tenant.permissions).toEqual(['document:editors', 'document:read', 'document:write']);
    expect(resource.permissions).toEqual(['editors', 'read', 'write']);
    expect(writes).not.toContainEqual(expect.objectContaining({ method: 'PATCH' }));
  });

  it.each(['/roles', '/resources', rolePath])(
    'does not write after failing to read %s',
    async failed => {
      const writes: string[] = [];
      let failedRead = false;
      vi.stubGlobal('fetch', (request: Request) => {
        const path = new URL(request.url).pathname;
        if (request.method === 'GET') {
          if (path.endsWith(failed)) {
            failedRead = true;
            return Response.json({ detail: 'unavailable' }, { status: 503 });
          }
          return Response.json([]);
        }
        if (failedRead) writes.push(path);
        if (path.endsWith('/resources/document/roles')) {
          return Response.json({ detail: 'already exists' }, { status: 409 });
        }
        return Response.json({});
      });
      const { setError, setStatus } = await apply();
      expect(setStatus).toHaveBeenCalledWith('error');
      expect(setError).toHaveBeenCalledWith(expect.stringContaining('unavailable'));
      expect(writes).toEqual([]);
    },
  );

  it.each([403, 409])(
    'handles resource creation status %i without any role replacement',
    async status => {
      const grants: unknown[] = [];
      vi.stubGlobal('fetch', async (request: Request) => {
        const path = new URL(request.url).pathname;
        if (request.method === 'GET') {
          if (path.endsWith(rolePath)) return Response.json({}, { status: 404 });
          return Response.json([]);
        }
        if (path.endsWith('/resources/document/roles')) {
          return Response.json({ detail: 'creation failed' }, { status });
        }
        if (path.endsWith(`${rolePath}/permissions`)) {
          grants.push(await request.json());
          return Response.json({ detail: 'grant failed' }, { status: 403 });
        }
        return Response.json({});
      });
      const { setError, setStatus } = await apply();
      expect(setStatus).toHaveBeenCalledWith('error');
      expect(grants).toEqual(status === 409 ? [{ permissions: ['write'] }] : []);
      expect(setError).toHaveBeenCalledWith(
        expect.stringContaining(status === 409 ? 'grant failed' : 'creation failed'),
      );
    },
  );

  it('creates scoped roles with distinct permissions', async () => {
    const writes: unknown[] = [];
    vi.stubGlobal('fetch', async (request: Request) => {
      const path = new URL(request.url).pathname;
      if (request.method === 'GET') {
        if (path.endsWith('/proxy_configs/openapi')) return new Response(null, { status: 404 });
        if (path.endsWith(rolePath)) return Response.json({}, { status: 404 });
        return Response.json([]);
      }
      if (path.endsWith('/roles')) writes.push(await request.json());
      return Response.json({});
    });
    const { setStatus } = await apply();
    expect(setStatus).toHaveBeenCalledWith('success');
    expect(writes).toEqual([
      expect.objectContaining({ key: 'editor', name: 'Editor', permissions: ['document:write'] }),
      expect.objectContaining({ key: 'editor', name: 'Document#Editor', permissions: ['write'] }),
    ]);
  });
});
