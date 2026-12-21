import { writeInput } from '#tests/utils/writeInput.js';
import React from 'react';
import { cleanup, render } from 'ink-testing-library';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import Copy, { options as copyOptions } from '#src/commands/env/copy.js';
import DataMigration, { options as migrationOptions } from '#src/commands/env/data-migration.js';

const initialExitCode = process.exitCode;
const apiKey = 'permit_key_'.concat('x'.repeat(97));
const project = { organization_id: 'org', id: 'project', key: 'web', name: 'Web' };
const scope = { organization_id: 'org', project_id: project.id };
const source = { ...scope, id: 'source-id', key: 'dev', name: 'Development' };
const target = { ...scope, id: 'target-id', key: 'prod', name: 'Production' };
const team = { key: 'team', name: 'Team', attributes: {} };
const copyPath = '/v2/projects/project/envs/source-id/copy';
const destination = '/v2/facts/project/target-id/tenants';
const calls: string[] = [];
const writes: { path: string; body: unknown }[] = [];

interface Fixture {
  auth?: object;
  environments?: object[];
  listError?: Response | Error;
  copy?: Response;
  targetTenants?: object[];
  failWrites?: boolean;
}

function serve({
  auth = scope,
  environments = [source, target],
  listError,
  copy: copyResponse = Response.json(target, { status: 201 }),
  targetTenants = [],
  failWrites,
}: Fixture = {}) {
  vi.stubGlobal('fetch', async (input: RequestInfo | URL, init?: RequestInit) => {
    const request = new Request(input, init);
    const { pathname: path, searchParams } = new URL(request.url);
    calls.push(`${request.method} ${path}`);
    if (request.method !== 'GET') {
      writes.push({ path, body: await request.json() });
      if (path === copyPath) return copyResponse;
      return Response.json(team, { status: failWrites ? 403 : 201 });
    }
    if (path === '/v2/api-key/scope') return Response.json(auth);
    if (path === '/v2/projects') return Response.json([project]);
    if (path === '/v2/projects/project/envs') {
      if (listError instanceof Error) throw listError;
      if (listError) return listError;
      const page = Number(searchParams.get('page'));
      const size = Number(searchParams.get('per_page'));
      return Response.json(environments.slice((page - 1) * size, page * size));
    }
    if (path === '/v2/facts/project/source-id/tenants') return Response.json([team]);
    if (path === destination) return Response.json(targetTenants);
    if (path.startsWith('/v2/facts/') || path.startsWith('/v2/schema/')) {
      return Response.json({ data: [], total_count: 0 });
    }
    throw new Error(`Unexpected request to ${path}`);
  });
}

function copy(options: object) {
  return render(<Copy options={copyOptions.parse({ apiKey, ...options })} />);
}

function migrate(options: object) {
  return render(<DataMigration options={migrationOptions.parse({ apiKey, ...options })} />);
}

async function finished(view: ReturnType<typeof render>, code: number) {
  await vi.waitFor(() => expect(process.exitCode).toBe(code));
  return view.frames.join('\n');
}

async function answer(view: ReturnType<typeof render>, prompt: string, input = '') {
  await vi.waitFor(() => expect(view.lastFrame()).toContain(prompt));
  if (input) {
    await writeInput(view.stdin, input);
    await vi.waitFor(() => expect(view.lastFrame()).toContain(input));
  }
  await writeInput(view.stdin, '\r');
}

beforeEach(() => {
  process.exitCode = undefined;
  calls.length = 0;
  writes.length = 0;
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  process.exitCode = initialExitCode;
});

describe('env copy', () => {
  it('copies only policies by default, resolving name and key in the same project', async () => {
    serve();
    const view = copy({ from: 'Development', to: 'prod' });
    expect(await finished(view, 0)).toContain('Environment copied successfully');
    expect(writes).toEqual([
      {
        path: copyPath,
        body: expect.objectContaining({
          target_env: { existing: 'target-id' },
          conflict_strategy: 'fail',
        }),
      },
    ]);
    expect(calls.some(call => call.includes('/facts/'))).toBe(false);
  });

  it('prompts for a source, name and description and migrates into the returned ID', async () => {
    serve({
      copy: Response.json({ ...scope, id: 'new-id', key: 'New_Env' }, { status: 201 }),
    });
    const view = copy({ dataMigration: true });
    await answer(view, 'Select a source environment');
    await answer(view, 'Input the new environment name', 'New Env');
    await answer(view, 'Input the new environment description', 'New description');
    expect(await finished(view, 0)).toContain('Data migration summary');
    expect(writes).toEqual([
      {
        path: copyPath,
        body: expect.objectContaining({
          target_env: { new: { name: 'New Env', key: 'New_Env', description: 'New description' } },
          conflict_strategy: 'fail',
        }),
      },
      { path: '/v2/facts/project/new-id/tenants', body: team },
    ]);
  });

  it('honors explicit overwrite for both policy copy and data conflicts', async () => {
    serve({ targetTenants: [{ ...team, name: 'Old name' }] });
    const view = copy({
      from: 'dev',
      to: 'prod',
      conflictStrategy: 'overwrite',
      dataMigration: true,
    });
    expect(await finished(view, 0)).toContain('1 succeeded, 0 failed');
    expect(writes[0]?.body).toMatchObject({ conflict_strategy: 'overwrite' });
    expect(calls.filter(call => !call.startsWith('GET'))).toEqual([
      `POST ${copyPath}`,
      `PATCH ${destination}/team`,
    ]);
  });

  it.each([
    [
      'unavailable with empty body',
      () =>
        new Response(null, {
          status: 503,
          headers: { 'Content-Length': '0' },
        }),
    ],
    ['malformed response', () => new Response('sensitive data', { status: 201 })],
    ['schema conflict', () => Response.json({ detail: 'conflict' }, { status: 409 })],
    ['missing identity', () => Response.json({}, { status: 201 })],
    ['wrong target', () => Response.json(source, { status: 201 })],
    ['wrong project', () => Response.json({ ...target, project_id: 'other' }, { status: 201 })],
  ] as const)('prevents data writes after %s', async (_, response) => {
    serve({ copy: response() });
    const view = copy({ from: 'dev', to: 'prod', dataMigration: true });
    const output = await finished(view, 1);
    expect(output).toMatch(/failed|verify/u);
    expect(output).not.toContain('sensitive');
    expect(writes).toHaveLength(1);
    expect(calls.some(call => call.includes('/facts/'))).toBe(false);
  });

  it.each([
    [{ from: 'dev', to: 'source-id' }, 'different'],
    [{ from: 'dev', name: '!!!' }, 'nonempty'],
    [{ from: 'dev', name: 'prod' }, 'exists'],
    [{ from: 'dev', to: 'prod', skipUsers: true }, '--data-migration'],
    [
      { from: 'dev', to: 'prod', skipUsers: true, skipResources: true, dataMigration: true },
      'only one',
    ],
    [{ apiKey: 'invalid' }, 'valid api key'],
  ] as const)('rejects invalid input %o before writes', async (options, message) => {
    serve();
    expect(await finished(copy(options), 1)).toContain(message);
    expect(writes).toHaveLength(0);
  });
});

describe('env data-migration', () => {
  it('resolves a named project and environments on later pages', async () => {
    const filler = Array.from({ length: 99 }, (_, index) => ({
      ...scope,
      id: `item-${index}`,
      key: `k${index}`,
      name: `Other ${index}`,
    }));
    serve({ auth: { organization_id: 'org' }, environments: [source, ...filler, target] });
    const view = migrate({
      project: 'Web',
      source: 'dev',
      target: 'Production',
      skipResources: true,
    });
    const output = await finished(view, 0);
    expect(output).toContain('tenants  1 succeeded, 0 failed, 0 skipped');
    expect(writes).toEqual([{ path: destination, body: team }]);
    expect(calls.some(call => call.includes('/resource_instances'))).toBe(false);
    expect(calls.some(call => call.includes('/users'))).toBe(true);
  });

  it('prompts for project and both environments, skipping users on request', async () => {
    serve({ auth: { organization_id: 'org' } });
    const view = migrate({ skipUsers: true });
    await answer(view, 'Select a project');
    await answer(view, 'Select a source environment');
    await answer(view, 'Select a target environment');
    expect(await finished(view, 0)).toContain('Data migration summary');
    expect(writes).toEqual([{ path: destination, body: team }]);
    expect(calls.some(call => call.includes('/users'))).toBe(false);
    expect(calls.some(call => call.includes('/resource_instances'))).toBe(true);
  });

  it.each([
    [new TypeError('fetch failed'), 'Could not read environments page 1'],
    [Response.json({}, { status: 403 }), 'HTTP 403'],
  ] as const)(
    'aborts before writes when listing environments fails (%s)',
    async (listError, message) => {
      serve({ listError });
      expect(await finished(migrate({ source: 'dev', target: 'prod' }), 1)).toContain(message);
      expect(writes).toHaveLength(0);
    },
  );

  it('refuses a project outside the authenticated scope', async () => {
    serve({ auth: { ...scope, project_id: 'restricted' } });
    const view = migrate({ source: 'dev', target: 'prod', project: 'web' });
    expect(await finished(view, 1)).toContain('does not match the API key');
    expect(writes).toHaveLength(0);
  });

  it('rejects an existing conflict before writing any data by default', async () => {
    serve({ targetTenants: [{ ...team, name: 'Another team' }] });
    const output = await finished(migrate({ source: 'dev', target: 'prod' }), 1);
    expect(output).toContain('--conflict-strategy overwrite');
    expect(writes).toHaveLength(0);
  });

  it('reports per-type failures and exits nonzero', async () => {
    serve({ failWrites: true });
    const output = await finished(migrate({ source: 'dev', target: 'prod' }), 1);
    expect(output).toContain('tenants  0 succeeded, 1 failed, 0 skipped');
    expect(output).toContain('HTTP 403');
    expect(output).toContain('Successful writes remain');
    expect(output).not.toContain(apiKey);
  });

  it.each([
    [[source], 'Unknown target'],
    [[source, target, { ...target, id: 'dup', key: 'other', name: 'prod' }], 'Ambiguous target'],
    [[source, { ...target, project_id: 'other' }], 'different project'],
    [[source, source], 'repeated entry'],
    [[source, { ...target, organization_id: 'other' }], 'Invalid'],
  ] as const)('refuses unsafe selections (%s)', async (environments, message) => {
    serve({ environments: [...environments] });
    expect(await finished(migrate({ source: 'dev', target: 'prod' }), 1)).toContain(message);
    expect(writes).toHaveLength(0);
  });
});
