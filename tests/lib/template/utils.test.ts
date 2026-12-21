import { afterEach, describe, expect, it, vi } from 'vitest';
import { applyTemplate, listTemplates } from '#src/lib/env/template/utils.js';
import { templates } from '#src/lib/env/template/definitions.js';
import { validateTemplate } from '#src/lib/env/template/validate.js';

const key = 'fixture-only';
const scope = { project_id: 'project', environment_id: 'environment' };
const schema = '/v2/schema/project/environment/';
const rulesPath = '/v2/facts/project/environment/set_rules';

afterEach(() => {
  vi.unstubAllGlobals();
});

interface Row {
  key: string;
  subject_resource?: string;
  subject_resource_id?: string;
  granted_to?: {
    when?: { no_direct_roles_on_object: boolean };
    users_with_role: unknown[];
  };
}

function environment() {
  const entries = new Map<string, Row[]>();
  const writes: { path: string; body: unknown }[] = [];
  const requests: Request[] = [];
  const fetch = vi.fn(async (request: Request) => {
    requests.push(request);
    const path = new URL(request.url).pathname;
    const rows = entries.get(path) ?? [];
    if (request.method === 'GET') {
      if (path.endsWith('/relations')) {
        return Response.json({ data: rows, total_count: rows.length });
      }
      return Response.json(rows);
    }
    const body = await request.json();
    writes.push({ path, body });
    if (path.endsWith('/implicit_grants')) {
      const role = path.split('/').at(-2);
      const target = entries.get(path.split(`/${role}/implicit_grants`)[0] ?? '');
      const record = target?.find(item => item.key === role);
      if (!record) return Response.json({}, { status: 404 });
      record.granted_to ??= { users_with_role: [] };
      record.granted_to.users_with_role.push(body);
      return Response.json(body);
    }
    if (path === rulesPath) {
      rows.push({
        ...body,
        key: String(rows.length),
        user_set: body.is_role ? `__autogen_${body.user_set}` : body.user_set,
      });
      entries.set(path, rows);
      return Response.json(rows);
    }
    const record = { ...body, id: `id-${body.key}` };
    rows.push(record);
    entries.set(path, rows);
    return Response.json(record);
  });
  vi.stubGlobal('fetch', fetch);
  return { requests, writes, entries, fetch };
}

describe('Native Permit templates', () => {
  it.each(listTemplates())('applies %s and replays without duplicate writes', async name => {
    const { writes, requests } = environment();
    const result = await applyTemplate(name, key, scope);
    const template = templates.get(name);
    if (!template) throw new Error('Missing template');
    expect(result.completed).toBe(Object.values(template).flat().length);
    expect(result.completed).toBe(writes.length);
    expect(result.action).toBeTruthy();
    expect(result.resource).toBeTruthy();
    const firstPost = requests.findIndex(request => request.method === 'POST');
    expect(firstPost).toBeGreaterThan(0);
    expect(requests.slice(firstPost).every(request => request.method === 'POST')).toBe(true);
    for (const request of requests) {
      expect(request.headers.get('Authorization')).toBe(`Bearer ${key}`);
      const url = new URL(request.url);
      expect(url.origin).toBe('https://api.permit.io');
      expect(url.pathname.startsWith(schema) || url.pathname === rulesPath).toBe(true);
    }
    expect(JSON.stringify(writes)).not.toContain(key);
    const next = await applyTemplate(name, key, scope);
    expect(next.completed).toBe(0);
    expect(writes).toHaveLength(result.completed);
  });

  it('sends the resource UUID for each set and grants through the correct endpoints', async () => {
    const { writes } = environment();
    const result = await applyTemplate('blogging-platform', key, scope);
    expect(result).toMatchObject({ resource: 'Comment', action: 'create' });
    expect(writes).toContainEqual({
      path: `${schema}condition_sets`,
      body: expect.objectContaining({ type: 'resourceset', resource_id: 'id-Post' }),
    });
    expect(writes).toContainEqual({
      path: `${schema}resources/Comment/roles/Moderator/implicit_grants`,
      body: {
        on_resource: 'Post',
        role: 'Author',
        linked_by_relation: 'parent',
        when: { no_direct_roles_on_object: false },
      },
    });
    expect(writes.at(-1)).toEqual({
      path: rulesPath,
      body: {
        permission: 'Post:read',
        user_set: 'Reader',
        resource_set: 'Free_Post',
        is_role: true,
        is_resource: false,
      },
    });
  });

  it('reads all pages and refuses an incompatible role before writing', async () => {
    const { writes, requests } = environment();
    vi.stubGlobal('fetch', async (request: Request) => {
      requests.push(request);
      const url = new URL(request.url);
      if (request.method !== 'GET') writes.push({ path: url.pathname, body: null });
      if (url.pathname.endsWith('/resources')) {
        return Response.json(
          url.searchParams.get('page') === '1'
            ? Array.from({ length: 100 }, (_, index) => ({ key: String(index) }))
            : [],
        );
      }
      const data =
        url.searchParams.get('page') === '1'
          ? [{ key: 'other' }]
          : [{ key: 'Reader', name: 'Reader', permissions: ['Comment:delete'] }];
      return Response.json({ data, total_count: 2 });
    });
    await expect(applyTemplate('blogging-platform', key, scope)).rejects.toThrow('role "Reader"');
    expect(writes).toEqual([]);
    expect(requests).toHaveLength(4);
  });

  it('reports confirmed progress and safely resumes an interrupted application', async () => {
    const { fetch, writes } = environment();
    const forward = fetch.getMockImplementation();
    fetch.mockImplementation(async request => {
      if (request.method === 'POST' && new URL(request.url).pathname.endsWith('/roles')) {
        return Response.json({ detail: `Bearer ${key}` }, { status: 403 });
      }
      if (!forward) throw new Error('No transport');
      return forward(request);
    });
    const error = await applyTemplate('blogging-platform', key, scope).catch(String);
    expect(error).toContain('after 2 of');
    expect(error).toContain('HTTP 403');
    expect(error).not.toContain(key);
    if (forward) fetch.mockImplementation(forward);
    await applyTemplate('blogging-platform', key, scope);
    expect(writes.filter(write => write.path.endsWith('/resources'))).toHaveLength(2);
    expect(writes.filter(write => write.path === rulesPath)).toHaveLength(1);
  });

  it.each([
    [{ data: null }, 'Expected a list'],
    [{ data: [], total_count: 1 }, 'Incomplete list'],
    [[{ key: 'duplicate' }, { key: 'duplicate' }], 'duplicate key'],
    [[{ key: 'Comment', id: 'conflict', name: 'Comment', actions: {} }], 'conflicts'],
  ])('rejects unsafe preflight data %o', async (body, message) => {
    const { fetch, writes } = environment();
    fetch.mockResolvedValueOnce(Response.json(body));
    await expect(applyTemplate('blogging-platform', key, scope)).rejects.toThrow(message);
    expect(writes).toEqual([]);
  });

  it('resumes when a relation identifies its subject by UUID instead of key', async () => {
    const { entries, writes } = environment();
    await applyTemplate('orm-data-filtering', key, scope);
    const relation = entries.get(`${schema}resources/task/relations`)?.[0];
    if (!relation) throw new Error('Expected a project to task relation');
    relation.subject_resource = 'id-project';
    relation.subject_resource_id = 'id-project';
    entries.delete(`${schema}resources/task/roles`);
    writes.length = 0;
    await expect(applyTemplate('orm-data-filtering', key, scope)).resolves.toMatchObject({
      completed: 2,
    });
    expect(writes.map(write => write.path)).toEqual([
      `${schema}resources/task/roles`,
      `${schema}resources/task/roles/Member/implicit_grants`,
    ]);
  });

  it('rejects a relation whose subject ID contradicts its key before any writes', async () => {
    const { entries, writes } = environment();
    await applyTemplate('orm-data-filtering', key, scope);
    const relation = entries.get(`${schema}resources/task/relations`)?.[0];
    if (!relation) throw new Error('Expected a project to task relation');
    relation.subject_resource_id = 'id-other';
    entries.delete(`${schema}resources/task/roles`);
    writes.length = 0;
    await expect(applyTemplate('orm-data-filtering', key, scope)).rejects.toThrow('task:parent');
    expect(writes).toEqual([]);
  });

  it.each([true, false])(
    'rejects a conflicting role-level condition before writes (grant exists: %s)',
    async grantExists => {
      const { entries, writes } = environment();
      await applyTemplate('blogging-platform', key, scope);
      const role = entries
        .get(`${schema}resources/Comment/roles`)
        ?.find(row => row.key === 'Moderator');
      if (!role?.granted_to) throw new Error('Expected a derived Moderator role');
      role.granted_to.when = { no_direct_roles_on_object: true };
      if (!grantExists) role.granted_to.users_with_role = [];
      entries.delete(rulesPath);
      writes.length = 0;
      await expect(applyTemplate('blogging-platform', key, scope)).rejects.toThrow(
        'Comment:Moderator',
      );
      expect(writes).toEqual([]);
    },
  );

  it('rejects conflicting conditions before creating missing objects', async () => {
    const { entries, writes } = environment();
    await applyTemplate('blogging-platform', key, scope);
    entries.delete(`${schema}roles`);
    entries.set(`${schema}condition_sets`, [{ key: 'Free_Post' }]);
    writes.length = 0;
    await expect(applyTemplate('blogging-platform', key, scope)).rejects.toThrow('Free_Post');
    expect(writes).toEqual([]);
  });

  it('rejects incomplete grant metadata before sending any writes', async () => {
    const { entries, writes } = environment();
    entries.set(rulesPath, [{ key: 'incomplete' }]);
    await expect(applyTemplate('blogging-platform', key, scope)).rejects.toThrow(
      'Incomplete condition set rule',
    );
    expect(writes).toEqual([]);
  });

  it.each([
    { label: 'empty', reply: [] },
    {
      label: 'unrelated',
      reply: [
        { user_set: '__autogen_Reader', resource_set: 'Free_Post', permission: 'Post:update' },
      ],
    },
  ])('does not count an $label rule response as a confirmed write', async ({ reply }) => {
    const { fetch } = environment();
    const forward = fetch.getMockImplementation();
    if (!forward) throw new Error('No transport');
    fetch.mockImplementation(async request => {
      if (request.method === 'POST' && new URL(request.url).pathname === rulesPath) {
        return Response.json(reply);
      }
      return forward(request);
    });
    await expect(applyTemplate('blogging-platform', key, scope)).rejects.toThrow(
      /Stopped at rule .* after 12 of 13 changes.*did not confirm/u,
    );
  });

  it('does not proceed without a confirmed resource ID', async () => {
    const { requests, fetch } = environment();
    fetch.mockImplementation(async request => {
      requests.push(request);
      if (request.method === 'GET') return Response.json([]);
      return Response.json({ key: 'project' });
    });
    await expect(applyTemplate('orm-data-filtering', key, scope)).rejects.toThrow('confirm the ID');
    expect(requests.filter(request => request.method === 'POST')).toHaveLength(1);
  });

  it('rejects missing credentials, missing environment ID or invalid name offline', async () => {
    const { fetch } = environment();
    await expect(applyTemplate('blog-access', '', scope)).rejects.toThrow('API key is required');
    await expect(applyTemplate('blog-access', key, {})).rejects.toThrow('environment');
    await expect(applyTemplate('../invalid', key, scope)).rejects.toThrow(
      'permit env template list',
    );
    expect(fetch).not.toHaveBeenCalled();
  });

  it('rejects missing grant dependencies before calling Permit', () => {
    const template = templates.get('blogging-platform');
    if (!template) throw new Error('Expected blogging template');
    expect(() => validateTemplate({ ...template, resourceRoles: [] })).toThrow('derivation');
    expect(() => validateTemplate({ ...template, sets: [] })).toThrow('rule');
    expect(() => validateTemplate({ ...template, resources: [] })).toThrow('permission');
  });
});
