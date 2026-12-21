import React from 'react';
import fs from 'node:fs/promises';
import { cleanup, render } from 'ink-testing-library';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import E2e, { options } from '#src/commands/test/generate/e2e.js';

const originalExitCode = process.exitCode;
const scope = { organization_id: 'org', project_id: 'proj', environment_id: 'env' };
const roles = [{ key: 'reader', permissions: ['Document:read'] }];
const resources = [
  { key: 'Document', id: 'docs', actions: { read: { key: 'read' }, edit: { key: 'edit' } } },
];
const employees = {
  key: 'employees',
  type: 'userset',
  conditions: { allOf: [{ 'user.department': { equals: 'Engineering' } }] },
};
const internal = {
  key: 'internal',
  type: 'resourceset',
  resource_id: 'docs',
  conditions: { allOf: [{ allOf: [{ 'resource.level': { 'less-than': 3 } }] }] },
};
const grant = { user_set: 'employees', resource_set: 'internal', permission: 'Document:edit' };
const writes: { endpoint: string; body: Record<string, unknown> }[] = [];
const requests: string[] = [];
const files = new Map<string, string>();

function setup(overrides: Record<string, unknown> = {}) {
  const responses: Record<string, unknown> = {
    scope,
    roles,
    resources,
    condition_sets: [employees, internal],
    set_rules: [grant],
    ...overrides,
  };
  vi.stubGlobal('fetch', async (request: Request) => {
    const url = new URL(request.url);
    const endpoint = url.pathname.split('/').at(-1)!;
    const page = url.searchParams.get('page') ?? '1';
    requests.push(`${endpoint}-${page}`);
    if (request.method !== 'GET') {
      writes.push({ endpoint, body: await request.json() });
      const failure = responses[`${request.method}-${endpoint}`];
      if (failure instanceof Response) return failure;
      return Response.json({}, { status: 201 });
    }
    const response = responses[`${endpoint}-${page}`] ?? responses[endpoint];
    if (response === undefined) throw new Error(`Unexpected read of ${endpoint}`);
    return response instanceof Response ? response : Response.json(response);
  });
}

function generate(flags: Record<string, unknown> = {}) {
  const parsed = options.parse({
    apiKey: `permit_key_${'x'.repeat(97)}`,
    dryRun: true,
    path: 'test.json',
    ...flags,
  });
  return render(<E2e options={parsed} />);
}

beforeEach(() => {
  setup();
  vi.spyOn(fs, 'mkdir').mockImplementation(async () => {});
  vi.spyOn(fs, 'writeFile').mockImplementation(async (file, body) => {
    files.set(String(file), String(body));
  });
  process.exitCode = undefined;
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  writes.length = 0;
  requests.length = 0;
  files.clear();
  process.exitCode = originalExitCode;
});

describe('permit test generate e2e', () => {
  it('writes a dry-run snapshot without creating a tenant or users', async () => {
    const { lastFrame } = generate();
    await vi.waitFor(() => expect(lastFrame()).toContain('Config saved'));
    expect(writes).toEqual([]);
    expect(requests).not.toContain('set_rules-1');
    const { config, users } = JSON.parse(files.get('test.json')!);
    expect(users.map(user => user.roles)).toEqual([[], ['reader']]);
    expect(config.map(check => check.result)).toEqual([false, false, true, false]);
    await vi.waitFor(() => expect(process.exitCode).toBe(0));
  });

  it('provisions distinct email addresses accepted by the user API', async () => {
    generate({ dryRun: false });
    await vi.waitFor(() => expect(process.exitCode).toBe(0));
    const addresses = writes
      .filter(write => write.endpoint === 'users')
      .map(write => write.body.email);
    expect(addresses).toHaveLength(2);
    expect(new Set(addresses).size).toBe(2);
    for (const address of addresses) {
      expect(address).toMatch(/^[a-zA-Z0-9-]{1,64}@example\.com$/u);
    }
  });

  it.each([{ models: ['ABAC', 'RBAC'] }, { models: ['RBAC', 'ABAC', 'ABAC'] }])(
    'combines $models once, including second-page grants',
    async ({ models }) => {
      setup({
        'condition_sets-1': { data: [employees], total_count: 2 },
        'condition_sets-2': { data: [internal], total_count: 2 },
        'set_rules-1': { data: [grant], total_count: 2 },
        'set_rules-2': { data: [{ ...grant, user_set: '__autogen_reader' }], total_count: 2 },
      });
      generate({ models });
      await vi.waitFor(() => expect(process.exitCode).toBe(0));
      expect(writes).toEqual([]);
      const { config, users } = JSON.parse(files.get('test.json')!);
      expect(users).toHaveLength(2);
      expect(config).toHaveLength(8);
      expect(config.slice(4)).toEqual([
        {
          user: { key: users[0].key, attributes: { department: 'Engineering' } },
          action: 'edit',
          resource: { type: 'Document', tenant: expect.any(String), attributes: { level: 2 } },
          result: true,
        },
        expect.objectContaining({ result: false }),
        expect.objectContaining({ user: users[1].key, result: true }),
        expect.objectContaining({ user: users[1].key, result: false }),
      ]);
      expect(requests.filter(path => path === 'roles-1')).toHaveLength(1);
      expect(requests.filter(path => path === 'resources-1')).toHaveLength(1);
      expect(requests.filter(path => path === 'set_rules-2')).toHaveLength(1);
    },
  );

  it('creates only requested ABAC data once, after reading and validating grants', async () => {
    setup({ set_rules: [{ ...grant, resource_set: '__autogen_Document' }] });
    generate({ models: ['ABAC', 'ABAC'], dryRun: false });
    await vi.waitFor(() => expect(process.exitCode).toBe(0));
    expect(writes.map(write => write.endpoint)).toEqual(['tenants', 'users']);
    const snapshot = JSON.parse(files.get('test.json')!);
    expect(snapshot).not.toHaveProperty('users');
    expect(snapshot.config.map(check => check.result)).toEqual([true, false]);
    expect(snapshot.config[0].user.key).toEqual(writes[1].body.key);
    expect(snapshot.config[0].resource.tenant).toEqual(writes[0].body.key);
  });

  it('keeps direct and inherited grants when a resource condition fails', async () => {
    setup({
      roles: [...roles, { key: 'editor', extends: ['reader'] }],
      set_rules: [{ ...grant, user_set: '__autogen_editor', permission: 'Document:read' }],
    });
    generate({ models: ['ABAC'] });
    await vi.waitFor(() => expect(process.exitCode).toBe(0));
    const { config, users } = JSON.parse(files.get('test.json')!);
    expect(users[0].roles).toEqual(['editor']);
    expect(config.map(check => check.result)).toEqual([true, true]);
  });

  it('honors direct and inherited group grants alongside ABAC grants', async () => {
    setup({
      resources: [{ ...resources[0], action_groups: { readers: ['read'] } }],
      roles: [
        { key: 'reader', permissions: ['Document:readers'] },
        { key: 'editor', extends: ['reader'] },
      ],
      set_rules: [{ ...grant, user_set: '__autogen_editor', permission: 'Document:read' }],
    });
    generate({ models: ['RBAC', 'ABAC'] });
    await vi.waitFor(() => expect(process.exitCode).toBe(0));
    const { config, users } = JSON.parse(files.get('test.json')!);
    expect(config).toHaveLength(8);
    for (const user of users) {
      const checks = config.filter(check => check.user === user.key);
      const reads = checks.filter(check => check.action === 'read');
      expect(reads).toHaveLength(user.roles.includes('editor') ? 3 : 1);
      for (const check of reads) expect(check.result).toBe(user.roles.length > 0);
      expect(checks).toContainEqual(expect.objectContaining({ action: 'edit', result: false }));
    }
    expect(writes).toEqual([]);
  });

  it('generates conditional checks for each concrete action in a group', async () => {
    setup({
      resources: [{ ...resources[0], action_groups: { all: ['read', 'edit'] } }],
      set_rules: [{ ...grant, permission: 'Document:all' }],
    });
    generate({ models: ['ABAC'] });
    await vi.waitFor(() => expect(process.exitCode).toBe(0));
    const { config } = JSON.parse(files.get('test.json')!);
    expect(config.map(check => [check.action, check.result])).toEqual([
      ['read', true],
      ['read', false],
      ['edit', true],
      ['edit', false],
    ]);
    expect(writes).toEqual([]);
  });

  it('honors a second grant for the same action when a condition fails', async () => {
    setup({
      condition_sets: [
        employees,
        internal,
        {
          ...employees,
          key: 'others',
          conditions: { 'user.department': { 'not-equals': 'Engineering' } },
        },
      ],
      set_rules: [grant, { ...grant, user_set: 'others' }],
    });
    generate({ models: ['ABAC'] });
    await vi.waitFor(() => expect(process.exitCode).toBe(0));
    const { config } = JSON.parse(files.get('test.json')!);
    expect(config.map(check => check.result)).toEqual([true, true, true, true]);
  });

  it.each([
    {
      metadata: { condition_sets: [{ ...employees, parent_id: 'unknown' }, internal] },
      match: 'Inherited condition',
    },
    {
      metadata: {
        condition_sets: [
          { ...employees, conditions: { 'user.group': { matches: '*' } } },
          internal,
        ],
      },
      match: 'Unsupported condition operator',
    },
    {
      metadata: {
        condition_sets: [
          { ...employees, conditions: { 'user.group': { equals: { ref: 'user.group' } } } },
          internal,
        ],
      },
      match: 'Cyclic condition reference',
    },
    { metadata: { roles: [] }, match: 'No roles' },
    {
      metadata: {
        resources: [{ ...resources[0], action_groups: { editors: ['missing'] } }],
        roles: [{ key: 'reader', permissions: ['Document:editors'] }],
      },
      match: 'Unknown action',
    },
    { metadata: { set_rules: [] }, match: 'No condition set rules' },
    { metadata: { set_rules: [{ ...grant, user_set: 'missing' }] }, match: 'Unresolved user set' },
    {
      metadata: { set_rules: [{ ...grant, resource_set: 'missing' }] },
      match: 'Unresolved resource set',
    },
    {
      metadata: { set_rules: [{ ...grant, permission: 'Document:missing' }] },
      match: 'Unknown permission',
    },
    {
      metadata: { condition_sets: [employees, { ...internal, resource_id: 'other' }] },
      match: 'another resource',
    },
    {
      metadata: { roles: [{ key: 'admin', extends: ['admin'] }] },
      match: 'Cyclic role inheritance',
    },
    { metadata: { roles: [{ key: 'admin', extends: ['absent'] }] }, match: 'Unknown role' },
    {
      metadata: { condition_sets: [employees, { ...internal, conditions: {} }] },
      match: 'empty condition',
    },
    {
      metadata: {
        'set_rules-1': { data: [grant], total_count: 2 },
        'set_rules-2': new Response('null', { status: 403 }),
      },
      match: '403',
    },
  ])('fails without writes when preflight reports $match', async ({ metadata, match }) => {
    setup(metadata);
    const { lastFrame } = generate({ models: ['ABAC', 'RBAC'], dryRun: false });
    await vi.waitFor(() => expect(process.exitCode).toBe(1));
    expect(lastFrame()).toContain(match);
    expect(writes).toEqual([]);
    expect(files.size).toBe(0);
  });

  it.each(['tenants', 'users'])('stops on failed %s creation', async endpoint => {
    setup({ [`POST-${endpoint}`]: new Response(null, { status: 409 }) });
    const { lastFrame } = generate({ dryRun: false });
    await vi.waitFor(() => expect(process.exitCode).toBe(1));
    expect(lastFrame()).toContain('409');
    expect(writes.at(-1)?.endpoint).toBe(endpoint);
    expect(files.size).toBe(0);
  });

  it.each(['jest', 'pytest', 'vitest'])(
    'saves the %s snippet with a working default config path',
    async snippet => {
      generate({ path: undefined, snippet, snippetPath: 'example.test' });
      await vi.waitFor(() => expect(files.has('example.test')).toBe(true));
      expect(files.has('authz-test.json')).toBe(true);
      expect(files.get('example.test')).toContain('authz-test.json');
      expect(files.get('example.test')).toContain('PERMIT_API_KEY');
      expect(files.get('example.test')).not.toContain('permit_key_');
      expect(writes).toEqual([]);
    },
  );

  it('reports config save errors and skips the snippet', async () => {
    vi.mocked(fs.writeFile).mockRejectedValueOnce(new Error('write failed'));
    const { lastFrame } = generate({ snippet: 'jest', snippetPath: 'generated.js' });
    await vi.waitFor(() => expect(process.exitCode).toBe(1));
    expect(lastFrame()).toContain('write failed');
    expect(files.size).toBe(0);
  });

  it('prints a single JSON config without a path', async () => {
    const { lastFrame } = generate({ path: undefined });
    await vi.waitFor(() => expect(process.exitCode).toBe(0));
    expect(JSON.parse(lastFrame()!).config).toHaveLength(4);
    expect(files.size).toBe(0);
  });

  it.each([
    { models: [] },
    { models: ['RBAC', 'unknown'] },
    { snippetPath: 'without-framework' },
    { snippet: 'pytest', snippetPath: './authz-test.json' },
    { snippet: 'pytest', snippetPath: 'file', path: './file' },
  ])('rejects invalid arguments %o', args => {
    expect(options.safeParse(args).success).toBe(false);
  });
});
