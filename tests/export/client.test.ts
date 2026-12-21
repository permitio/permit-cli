import { afterEach, describe, expect, it, vi } from 'vitest';
import { createExportClient } from '#src/lib/env/export/client.js';

const scope = { project_id: 'project', environment_id: 'environment' };
const base = '/v2/schema/project/environment';

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('Terraform export reads', () => {
  it('uses the validated environment and key for each schema and facts endpoint', async () => {
    const requests: Request[] = [];
    vi.stubGlobal('fetch', (request: Request) => {
      requests.push(request);
      const data = request.url.endsWith('/__user') ? { key: '__user' } : [];
      return Promise.resolve(Response.json(data));
    });

    const { api } = createExportClient('test-key', scope);
    await expect(api.resources.get('__user')).resolves.toEqual({ key: '__user' });
    await api.resources.list();
    await api.roles.list();
    await api.actionGroups.list({ resourceKey: 'my document' });
    await api.resourceRoles.list({ resourceKey: 'my document' });
    await api.resourceRelations.list({ resourceKey: 'my document' });
    await api.conditionSets.list();
    await api.conditionSetRules.list();

    expect(requests.map(request => new URL(request.url).pathname)).toEqual([
      `${base}/resources/__user`,
      `${base}/resources`,
      `${base}/roles`,
      `${base}/resources/my%20document/action_groups`,
      `${base}/resources/my%20document/roles`,
      `${base}/resources/my%20document/relations`,
      `${base}/condition_sets`,
      '/v2/facts/project/environment/set_rules',
    ]);
    for (const request of requests) {
      expect(request.method).toBe('GET');
      expect(request.headers.get('Authorization')).toBe('Bearer test-key');
    }
  });

  it('reuses one schema snapshot per export, then refreshes it for the next export', async () => {
    const resource = { id: 'doc', key: 'document', actions: { read: { name: 'Read' } } };
    const set = { id: 'draft', key: 'drafts', type: 'resourceset', resource_id: 'doc' };
    let deleted = false;
    vi.stubGlobal('fetch', (request: Request) => {
      const { pathname } = new URL(request.url);
      const data = pathname.endsWith('/resources') ? [resource] : [set];
      return Response.json(deleted ? [] : data);
    });
    const { api } = createExportClient('test-key', scope);
    await api.resources.list();
    await api.conditionSets.list();
    deleted = true;
    await expect(api.resources.list()).resolves.toEqual([resource]);
    await expect(api.conditionSets.list()).resolves.toEqual([set]);
    const next = createExportClient('test-key', scope);
    await expect(next.api.resources.list()).resolves.toEqual([]);
    await expect(next.api.conditionSets.list()).resolves.toEqual([]);
  });

  it('rejects overlapping pages even when the row count matches the reported total', async () => {
    const doc = { id: 'doc', key: 'document', name: 'Document' };
    const first = [{ id: 'owner', key: 'owner' }, doc];
    const second = [
      { ...doc, name: 'Renamed' },
      { id: 'folder', key: 'folder' },
    ];
    vi.stubGlobal(
      'fetch',
      vi
        .fn()
        .mockResolvedValueOnce(Response.json({ data: first, total_count: 4 }))
        .mockResolvedValueOnce(Response.json({ data: second, total_count: 4 })),
    );
    const { api } = createExportClient('test-key', scope);
    await expect(api.resources.list()).rejects.toThrow('Repeated');
  });

  it('rejects duplicate records inside a single page', async () => {
    const doc = { id: 'doc', key: 'document' };
    vi.stubGlobal('fetch', () => Response.json({ data: [doc, doc], total_count: 2 }));
    const { api } = createExportClient('test-key', scope);
    await expect(api.resources.list()).rejects.toThrow('Repeated record');
  });

  it('rejects a repeated key in an array continuation page without ids', async () => {
    const firstPage = Array.from({ length: 100 }, (_, index) => ({ key: String(index) }));
    vi.stubGlobal(
      'fetch',
      vi
        .fn()
        .mockResolvedValueOnce(Response.json(firstPage))
        .mockResolvedValueOnce(Response.json([{ key: '99' }, { key: '100' }])),
    );
    const { api } = createExportClient('test-key', scope);
    await expect(api.resources.list()).rejects.toThrow('Repeated');
  });

  it('reads subsequent pages after a full array response', async () => {
    const firstPage = Array.from({ length: 100 }, (_, index) => ({ key: String(index) }));
    const fetchPage = vi
      .fn()
      .mockResolvedValueOnce(Response.json(firstPage))
      .mockResolvedValueOnce(Response.json([{ key: 'last' }]));
    vi.stubGlobal('fetch', fetchPage);
    const { api } = createExportClient('test-key', scope);
    await expect(api.resources.list()).resolves.toEqual([...firstPage, { key: 'last' }]);
    expect(fetchPage.mock.calls.map(([request]) => new URL(request.url).search)).toEqual([
      '?page=1&per_page=100',
      '?page=2&per_page=100',
    ]);
  });

  it('combines response envelopes up to the reported total', async () => {
    const fetchPage = vi
      .fn()
      .mockResolvedValueOnce(Response.json({ data: [{ key: 'parent' }], total_count: 2 }))
      .mockResolvedValueOnce(Response.json({ data: [{ key: 'owner' }], total_count: 2 }));
    vi.stubGlobal('fetch', fetchPage);
    const { api } = createExportClient('test-key', scope);
    await expect(api.resourceRelations.list({ resourceKey: 'document' })).resolves.toEqual([
      { key: 'parent' },
      { key: 'owner' },
    ]);
  });

  it.each([
    { data: [], total_count: 2 },
    { data: [{ key: 'child' }], total_count: 3 },
    { data: [{ key: 'child' }, { key: 'other' }], total_count: 2 },
    { data: [{ key: 'child' }] },
    [{ key: 'child' }],
  ])('rejects an inconsistent continuation page %#', async continuation => {
    const fetchPage = vi
      .fn()
      .mockResolvedValueOnce(Response.json({ data: [{ key: 'parent' }], total_count: 2 }))
      .mockResolvedValueOnce(Response.json(continuation));
    vi.stubGlobal('fetch', fetchPage);
    const { api } = createExportClient('test-key', scope);
    await expect(api.resourceRelations.list({ resourceKey: 'doc' })).rejects.toThrow(
      'Incomplete or inconsistent',
    );
  });

  it('stops when an endpoint repeats the previous full page', async () => {
    const page = Array.from({ length: 100 }, (_, index) => ({ key: String(index) }));
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValueOnce(Response.json(page)).mockResolvedValueOnce(Response.json(page)),
    );
    const { api } = createExportClient('test-key', scope);
    await expect(api.roles.list()).rejects.toThrow('Repeated page');
  });

  it('rejects missing environment scope before making a request', () => {
    const fetchPage = vi.fn();
    vi.stubGlobal('fetch', fetchPage);
    expect(() => createExportClient('test-key', { project_id: 'project' })).toThrow('environment');
    expect(fetchPage).not.toHaveBeenCalled();
  });

  it('rejects malformed lists', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(Response.json({ data: 'invalid' })));
    const { api } = createExportClient('test-key', scope);
    await expect(api.roles.list()).rejects.toThrow('Expected a list');
  });

  it('reports HTTP errors without returning the server response as export data', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(Response.json({ detail: 'private' }, { status: 403 })),
    );
    const { api } = createExportClient('test-key', scope);
    await expect(api.roles.list()).rejects.toThrow('HTTP 403');
  });
});
