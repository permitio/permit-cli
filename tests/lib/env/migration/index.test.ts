import { afterEach, describe, expect, it, vi } from 'vitest';
import { migrateData } from '#src/lib/env/migration/index.js';

const options = {
  token: 'unit-test-token',
  projectId: 'project',
  sourceId: 'source',
  targetId: 'target',
  skipUsers: false,
  skipResources: false,
  conflictStrategy: 'fail',
} as const;
const tenant = { key: 'east', name: 'East', attributes: { region: 'eu' } };
const other = { key: 'west', name: 'West', attributes: {} };
const person = {
  key: 'person+1@example.test',
  email: 'person@example.test',
  first_name: 'One',
  attributes: { profile: { groups: ['a', 'b'], active: true } },
};
const user = { ...person, associated_tenants: [{ tenant: 'east' }, { tenant: 'west' }] };
const folder = { tenant: 'east', resource: 'folder', key: '1', attributes: {} };
const file = { tenant: 'east', resource: 'file', key: '1', attributes: { private: true } };
const teamRole = { tenant: 'east', user: person.key, role: 'viewer' };
const fileRole = { ...teamRole, resource_instance: 'file:1' };
const tuple = { tenant: 'east', subject: 'folder:1', object: 'file:1', relation: 'parent' };
const resources = [
  { key: 'folder' },
  { key: 'file', roles: { viewer: {} }, relations: { parent: { resource: 'folder' } } },
];
const facts = {
  tenants: [tenant, other],
  users: [user],
  resource_instances: [folder, file],
  role_assignments: [teamRole, fileRole],
  relationship_tuples: [tuple],
};
const schema = { resources, roles: [{ key: 'viewer' }] };
const target = '/v2/facts/project/target/';

interface Write {
  path: string;
  method: string;
  body: Record<string, unknown>;
}
type Tables = Record<string, readonly unknown[]>;
interface Fixtures {
  source?: Tables;
  destination?: Tables;
  policy?: Tables;
  page?: (url: URL) => Response | undefined;
  write?: (request: Write) => Response | undefined;
}

function mockPermit({
  source = facts,
  destination = {},
  policy = schema,
  page,
  write,
}: Fixtures = {}) {
  const writes: Write[] = [];
  const reads: string[] = [];
  vi.stubGlobal(
    'fetch',
    vi.fn((url: URL, init: RequestInit) => {
      expect(url.origin).toBe('https://api.permit.io');
      expect(init.headers).toMatchObject({ Authorization: `Bearer ${options.token}` });
      const path = url.pathname;
      if (init.method === 'GET') {
        reads.push(path);
        const replacement = page?.(url);
        if (replacement) return replacement;
        const [area, project, environment, table] = path.split('/').slice(2);
        expect(project).toBe('project');
        const dataTables = environment === 'source' ? source : destination;
        const tables = area === 'schema' ? policy : dataTables;
        const data = tables[table ?? ''] ?? [];
        // Model a server-side page cap smaller than the requested size.
        const start = Number(url.searchParams.get('page')) - 1;
        return Response.json({ data: data.slice(start, start + 1), total_count: data.length });
      }
      const request = {
        path,
        method: String(init.method),
        body: JSON.parse(String(init.body)),
      };
      writes.push(request);
      return write?.(request) ?? Response.json(request.body, { status: 201 });
    }),
  );
  return { writes, reads };
}

afterEach(() => vi.unstubAllGlobals());

describe('environment data migration', () => {
  it('copies all pages in dependency order, including roleless memberships', async () => {
    const source = {
      ...facts,
      users: [{ ...user, id: 'source-id', created_at: 'never copy' }],
      role_assignments: [teamRole, { ...fileRole, role_id: 'source-role', user_id: 'source-id' }],
    };
    const { writes } = mockPermit({ source });
    const result = await migrateData(options);
    expect(writes.map(entry => entry.method)).toEqual(Array.from({ length: 10 }, () => 'POST'));
    expect(writes.map(entry => entry.path)).toEqual(
      [
        'tenants',
        'tenants',
        'users',
        'role_assignments',
        'role_assignments',
        'resource_instances',
        'resource_instances',
        'role_assignments',
        'role_assignments',
        'relationship_tuples',
      ].map(path => target + path),
    );
    expect(writes.map(entry => entry.body)).toEqual([
      tenant,
      other,
      person,
      { tenant: 'east', user: person.key, role: '__role_tenant_association' },
      { tenant: 'west', user: person.key, role: '__role_tenant_association' },
      folder,
      file,
      teamRole,
      fileRole,
      tuple,
    ]);
    expect(result.roleAssignments).toEqual({ success: 2, failed: 0, skipped: 0 });
    expect(result.memberships.success).toBe(2);
  });

  it('preserves identical records, the default tenant and extra target records', async () => {
    const extra = { key: 'default', name: 'Default Tenant', attributes: {} };
    const { writes } = mockPermit({
      source: { ...facts, tenants: [extra, ...facts.tenants] },
      destination: {
        ...facts,
        tenants: [other, tenant, extra],
        users: [user, { key: 'untouched' }],
      },
    });
    const result = await migrateData(options);
    expect(writes).toEqual([]);
    expect(result.tenants.skipped).toBe(3);
    expect(result.roleAssignments.skipped).toBe(2);
    expect(result.relationshipTuples.skipped).toBe(1);
  });

  it('uses stable keys when instance reads echo environment-specific identifiers', async () => {
    const source = {
      ...facts,
      tenants: [{ ...tenant, id: 'source-tenant' }, other],
      resource_instances: [
        folder,
        {
          ...file,
          id: 'source-instance',
          resource: 'source-resource',
          tenant: 'source-tenant',
        },
      ],
      role_assignments: [
        {
          user: person.key,
          role: 'viewer',
          tenant: null,
          tenant_id: 'source-tenant',
          resource_instance_id: 'source-instance',
        },
      ],
    };
    const { writes } = mockPermit({
      source,
      policy: { resources: [{ key: 'folder' }, { ...resources[1], id: 'source-resource' }] },
    });
    const result = await migrateData(options);
    expect(result.resourceInstances.success).toBe(2);
    expect(writes.map(entry => entry.body)).toContainEqual(file);
    expect(writes.map(entry => entry.body)).toContainEqual(fileRole);
    expect(JSON.stringify(writes)).not.toContain('source-');
  });

  it('accepts both full and short bare array pages', async () => {
    const tenants = Array.from({ length: 101 }, (_, index) => ({ ...tenant, key: String(index) }));
    const { writes } = mockPermit({
      source: {},
      page: url => {
        if (!url.pathname.endsWith('/source/tenants')) return;
        const offset = (Number(url.searchParams.get('page')) - 1) * 100;
        return Response.json(tenants.slice(offset, offset + 100));
      },
    });
    const result = await migrateData(options);
    expect(result.tenants.success).toBe(101);
    expect(writes.at(-1)?.body).toEqual(tenants.at(-1));
  });

  it('resolves an unqualified instance key by ID when different types share that key', async () => {
    const { writes } = mockPermit({
      source: {
        ...facts,
        resource_instances: [
          { ...folder, id: 'folder-id' },
          { ...file, id: 'file-id' },
        ],
        role_assignments: [
          { ...teamRole, resource_instance: '1', resource_instance_id: 'file-id' },
        ],
      },
    });
    const result = await migrateData(options);
    expect(result.roleAssignments.success).toBe(1);
    expect(writes.map(entry => entry.body)).toContainEqual(fileRole);
  });

  it('refuses an instance grant whose ID and key select different records', async () => {
    const { writes } = mockPermit({
      source: {
        ...facts,
        resource_instances: [{ ...folder, id: 'folder-id' }, file],
        role_assignments: [{ ...fileRole, resource_instance_id: 'folder-id' }],
      },
    });
    await expect(migrateData(options)).rejects.toThrow(/inconsistent instance/iu);
    expect(writes).toEqual([]);
  });

  it.each([
    ['tenant', { tenant_id: 'west-id' }],
    ['user', { user_id: 'someone-else-id' }],
  ] as const)('refuses a role grant with conflicting %s identity', async (kind, ids) => {
    const { writes } = mockPermit({
      source: {
        ...facts,
        tenants: [tenant, { ...other, id: 'west-id' }],
        users: [user, { key: 'someone-else', id: 'someone-else-id' }],
        role_assignments: [{ ...teamRole, ...ids }],
      },
    });
    await expect(migrateData(options)).rejects.toThrow(`Inconsistent ${kind}`);
    expect(writes).toEqual([]);
  });

  it.each(['fail', 'overwrite'] as const)(
    'rejects a user email owned by another target key before writing (%s)',
    async conflictStrategy => {
      const { writes } = mockPermit({
        destination: { users: [{ key: 'other-key', email: person.email }] },
      });
      await expect(migrateData({ ...options, conflictStrategy })).rejects.toThrow(/email/iu);
      expect(writes).toEqual([]);
    },
  );

  it.each([
    { environment_id: 'other-environment' },
    { project_id: 'other-project' },
    { env_id: 'other-environment' },
    { proj_id: 'other-project' },
  ])('rejects a record outside the requested scope (%o)', async scope => {
    const { writes } = mockPermit({
      source: { ...facts, users: [{ ...user, ...scope }] },
    });
    await expect(migrateData(options)).rejects.toThrow(/Invalid record.*users.*source/u);
    expect(writes).toEqual([]);
  });

  it('refuses to combine counted and uncounted pages', async () => {
    const { writes } = mockPermit({
      page: url =>
        url.pathname.endsWith('/source/tenants') && url.searchParams.get('page') === '2'
          ? Response.json([other])
          : undefined,
    });
    await expect(migrateData(options)).rejects.toThrow(/page count.*tenants.*page 2/u);
    expect(writes).toEqual([]);
  });

  it('aborts a repeated page before writing', async () => {
    const rows = Array.from({ length: 100 }, (_, index) => ({ ...tenant, key: String(index) }));
    const { writes } = mockPermit({ page: () => Response.json(rows) });
    await expect(migrateData(options)).rejects.toThrow(/Repeated page/u);
    expect(writes).toEqual([]);
  });

  it('requires explicit overwrite for differences before any writes', async () => {
    const { writes } = mockPermit({
      destination: { resource_instances: [{ ...file, attributes: {} }] },
    });
    await expect(migrateData(options)).rejects.toThrow(/file:1.*overwrite/u);
    expect(writes).toEqual([]);
  });

  it('patches just mutable fields, addressed by target keys', async () => {
    const destination = {
      ...facts,
      tenants: [{ ...tenant, name: 'Old' }, other],
      users: [{ ...user, attributes: {} }],
      resource_instances: [folder, { ...file, attributes: {} }],
    };
    const { writes } = mockPermit({ destination });
    await migrateData({ ...options, conflictStrategy: 'overwrite' });
    const { key: _key, ...fields } = person;
    expect(writes).toEqual([
      {
        path: `${target}tenants/east`,
        method: 'PATCH',
        body: { name: 'East', attributes: tenant.attributes },
      },
      { path: `${target}users/${encodeURIComponent(person.key)}`, method: 'PATCH', body: fields },
      {
        path: `${target}resource_instances/file%3A1`,
        method: 'PATCH',
        body: { attributes: file.attributes },
      },
    ]);
  });

  it('never moves a pre-existing instance between tenants, even on overwrite', async () => {
    const { writes } = mockPermit({
      destination: { resource_instances: [{ ...file, tenant: 'west' }] },
    });
    await expect(migrateData({ ...options, conflictStrategy: 'overwrite' })).rejects.toThrow(
      /another tenant/u,
    );
    expect(writes).toEqual([]);
  });

  it.each([
    [
      'unresolved tenant',
      { role_assignments: [{ user: person.key, role: 'viewer' }] },
      /resolve.*tenant/u,
    ],
    ['missing user', { users: [] }, /Missing source/u],
    ['missing endpoint', { resource_instances: [file] }, /folder:1/u],
    ['duplicate key', { tenants: [tenant, tenant] }, /duplicate/u],
    [
      'wrong tenant',
      { resource_instances: [{ ...folder, tenant: 'west' }, file] },
      /another tenant/u,
    ],
    [
      'missing instance key',
      { role_assignments: [{ ...teamRole, resource_instance_id: 'id' }] },
      /instance grant/u,
    ],
  ] as const)('rejects %s before writing', async (_label, overrides, reason) => {
    const { writes } = mockPermit({ source: { ...facts, ...overrides } });
    await expect(migrateData(options)).rejects.toThrow(reason);
    expect(writes).toEqual([]);
  });

  it.each([
    ['duplicate role keys', { roles: [...schema.roles, ...schema.roles] }, /duplicate/u],
    ['tenant role', { roles: [] }, /missing role viewer/u],
    ['type', { resources: [] }, /missing resource/u],
    [
      'instance role',
      { resources: [{ key: 'folder' }, { key: 'file' }] },
      /missing role file:viewer/u,
    ],
    [
      'relation',
      { resources: [{ key: 'folder' }, { key: 'file', roles: { viewer: {} } }] },
      /relation parent/u,
    ],
  ] as const)('checks the target %s before writing', async (_label, overrides, reason) => {
    const { writes } = mockPermit({ policy: { ...schema, ...overrides } });
    await expect(migrateData(options)).rejects.toThrow(reason);
    expect(writes).toEqual([]);
  });

  it('skips users, memberships and grants while migrating instances and tuples', async () => {
    const { writes, reads } = mockPermit();
    const result = await migrateData({ ...options, skipUsers: true });
    expect(reads.join(' ')).not.toMatch(/\/users|role_assignments|\/roles/u);
    expect(writes.map(entry => entry.body)).toEqual([tenant, other, folder, file, tuple]);
    expect(result.users.success).toBe(0);
  });

  it('skips instances, instance grants and tuples while keeping tenant grants', async () => {
    const { writes, reads } = mockPermit();
    const result = await migrateData({ ...options, skipResources: true });
    expect(reads.join(' ')).not.toMatch(/resource_instances|relationship_tuples|\/resources/u);
    expect(writes.at(-1)?.body).toEqual(teamRole);
    expect(result.roleAssignments.success).toBe(1);
  });

  it.each([
    { skipResources: true, skipUsers: true },
    { targetId: options.sourceId },
    { projectId: '' },
    { token: '' },
  ])('refuses invalid selection before reading data', async overrides => {
    mockPermit();
    await expect(migrateData({ ...options, ...overrides })).rejects.toThrow(/Select/u);
    expect(fetch).not.toHaveBeenCalled();
  });

  it('stops on a failed later page without partial writes', async () => {
    const { writes } = mockPermit({
      page: url =>
        url.pathname.endsWith('/tenants') && url.searchParams.get('page') === '2'
          ? new Response('private response', { status: 403 })
          : undefined,
    });
    await expect(migrateData(options)).rejects.toThrow(/tenants.*page 2.*HTTP 403/u);
    expect(writes).toEqual([]);
  });

  it.each([
    [() => new Response('not-json'), /Invalid JSON/u],
    [() => Response.json({ data: [] }), /page count/u],
    [() => Response.json({ data: [], total_count: 1 }), /Incomplete/u],
    [() => Response.json([{ name: 'no key' }]), /Invalid record/u],
  ] as const)('stops before writing on malformed pages', async (page, reason) => {
    const { writes } = mockPermit({ page });
    await expect(migrateData(options)).rejects.toThrow(reason);
    expect(writes).toEqual([]);
  });

  it('keeps independent writes and skips dependencies of a failed write', async () => {
    const { writes } = mockPermit({
      write: request =>
        request.body['resource'] === 'file'
          ? new Response('private response', { status: 503 })
          : undefined,
    });
    const onError = vi.fn();
    const result = await migrateData({ ...options, onError });
    expect(result.resourceInstances).toEqual({ success: 1, failed: 1, skipped: 0 });
    expect(result.roleAssignments).toEqual({ success: 1, failed: 0, skipped: 1 });
    expect(result.relationshipTuples.skipped).toBe(1);
    expect(writes.at(-1)?.body).toEqual(teamRole);
    expect(onError).toHaveBeenCalledWith(expect.stringMatching(/file:1.*HTTP 503/u));
    expect(JSON.stringify(onError.mock.calls)).not.toContain('private response');
  });

  it('does not retry an ambiguous network failure or expose connection details', async () => {
    const { writes } = mockPermit({
      write: request => {
        if (request.body['key'] === person.key) throw new Error('private connection detail');
      },
    });
    const onError = vi.fn();
    const result = await migrateData({ ...options, onError });
    expect(writes.filter(entry => entry.path.endsWith('/users'))).toHaveLength(1);
    expect(result.users.failed).toBe(1);
    expect(result.memberships.skipped).toBe(2);
    expect(result.roleAssignments.skipped).toBe(2);
    expect(result.relationshipTuples.success).toBe(1);
    expect(JSON.stringify(onError.mock.calls)).not.toContain('private connection detail');
  });

  it.each([1, 3])('bounds rate-limit retries after %i rejected attempts', async limit => {
    let attempts = 0;
    const { writes } = mockPermit({
      source: { tenants: [tenant] },
      write: () => {
        attempts++;
        return attempts <= limit
          ? new Response(null, { status: 429, headers: { 'Retry-After': '0' } })
          : undefined;
      },
    });
    const result = await migrateData(options);
    expect(writes).toHaveLength(Math.min(limit + 1, 3));
    expect(result.tenants.failed).toBe(limit === 3 ? 1 : 0);
  });

  it('reports a malformed create response without exposing its contents', async () => {
    const onError = vi.fn();
    mockPermit({ source: { tenants: [tenant] }, write: () => new Response('private data') });
    const result = await migrateData({ ...options, onError });
    expect(result.tenants.failed).toBe(1);
    expect(onError).toHaveBeenCalledWith(expect.stringMatching(/invalid JSON/u));
    expect(JSON.stringify(onError.mock.calls)).not.toContain('private data');
  });

  it('does not accept a conflicting 200 response after preflight', async () => {
    const { writes } = mockPermit({
      source: { tenants: [tenant, other] },
      write: request =>
        Response.json(
          request.body['key'] === 'east' ? { ...tenant, name: 'Concurrent update' } : other,
        ),
    });
    const result = await migrateData(options);
    expect(result.tenants).toEqual({ success: 1, failed: 1, skipped: 0 });
    expect(writes).toHaveLength(2);
  });
});
