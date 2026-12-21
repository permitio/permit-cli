import { writeInput } from '#tests/utils/writeInput.js';
import React from 'react';
import { cleanup, render } from 'ink-testing-library';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import Delete, { options } from '#src/commands/env/delete.js';

const apiKey = 'permit_key_'.concat('x'.repeat(97));
const path = '/v2/projects/project1/envs';
const target = { id: 'env2', name: 'Sandbox', key: 'test' };
const requests: string[] = [];
let lookup: Response;
let deletion: Response;

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
  vi.spyOn(process, 'exit').mockImplementation(() => undefined as never);
  lookup = Response.json(target);
  deletion = new Response(null, { status: 204 });
  requests.length = 0;
  vi.stubGlobal('fetch', async (input: RequestInfo, init?: RequestInit) => {
    const request = new Request(input, init);
    const url = new URL(request.url);
    if (url.pathname === '/v2/api-key/scope') {
      return Response.json({ organization_id: 'org1', project_id: 'project1' });
    }
    requests.push(`${request.method} ${url.pathname}`);
    return request.method === 'GET' ? lookup : deletion;
  });
});

afterEach(() => {
  cleanup();
  vi.clearAllTimers();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

function remove(envId?: string, force = false) {
  return render(<Delete options={options.parse({ apiKey, envId, force })} />);
}

describe('environment deletion', () => {
  it('loads the requested ID before deleting exactly that environment with --force', async () => {
    const { lastFrame } = remove('env2', true);
    await vi.waitFor(() => expect(lastFrame()).toContain('Environment successfully deleted'));
    expect(requests).toEqual([`GET ${path}/env2`, `DELETE ${path}/env2`]);
    await vi.advanceTimersByTimeAsync(500);
    expect(process.exit).toHaveBeenCalledWith(0);
  });

  it('identifies the environment before confirmation and deletes by its resolved ID', async () => {
    const { lastFrame, stdin } = remove('test');
    await vi.waitFor(() => expect(lastFrame()).toContain('Sandbox (test)'));
    expect(requests).toEqual([`GET ${path}/test`]);
    await writeInput(stdin, 'delete');
    await vi.waitFor(() => expect(lastFrame()).toContain('\ndelete'));
    await writeInput(stdin, '\r');
    await vi.waitFor(() => expect(lastFrame()).toContain('Environment successfully deleted'));
    expect(requests).toEqual([`GET ${path}/test`, `DELETE ${path}/env2`]);
  });

  it('cancels without deleting if the user does not confirm', async () => {
    const { lastFrame, stdin } = remove('env2');
    await vi.waitFor(() => expect(lastFrame()).toContain('Sandbox (test)'));
    await writeInput(stdin, '\r');
    await vi.waitFor(() => expect(lastFrame()).toContain('Deletion cancelled'));
    expect(requests).toEqual([`GET ${path}/env2`]);
    await vi.advanceTimersByTimeAsync(500);
    expect(process.exit).toHaveBeenCalledWith(1);
  });

  it('does not delete if the lookup returns an error', async () => {
    lookup = Response.json({ detail: 'Environment not found' }, { status: 404 });
    const { lastFrame } = remove('missing', true);
    await vi.waitFor(() => expect(lastFrame()).toContain('Environment not found'));
    expect(requests).toEqual([`GET ${path}/missing`]);
    await vi.advanceTimersByTimeAsync(500);
    expect(process.exit).toHaveBeenCalledWith(1);
  });

  it('refuses to delete when the lookup omits the environment ID', async () => {
    lookup = Response.json({ name: 'Sandbox', key: 'test' });
    const { lastFrame } = remove('test', true);
    await vi.waitFor(() => expect(lastFrame()).toContain('Failed to fetch environment'));
    expect(requests).toEqual([`GET ${path}/test`]);
  });

  it('reports a rejected deletion and exits unsuccessfully', async () => {
    deletion = Response.json({ detail: 'Forbidden' }, { status: 403 });
    const { lastFrame } = remove('env2', true);
    await vi.waitFor(() => expect(lastFrame()).toContain('Failed to delete environment'));
    expect(requests).toEqual([`GET ${path}/env2`, `DELETE ${path}/env2`]);
    await vi.advanceTimersByTimeAsync(500);
    expect(process.exit).toHaveBeenCalledWith(1);
  });

  it('still requires a menu selection when --force is used without an ID', async () => {
    lookup = Response.json([{ id: 'env1', key: 'keep', name: 'Keep' }, target]);
    const { lastFrame, stdin } = remove(undefined, true);
    await vi.waitFor(() => expect(lastFrame()).toContain('Sandbox (test)'));
    expect(requests).toEqual([`GET ${path}`]);
    await writeInput(stdin, '2');
    await vi.waitFor(() => expect(lastFrame()).toContain('Environment successfully deleted'));
    expect(requests).toEqual([`GET ${path}`, `DELETE ${path}/env2`]);
  });

  it('stops when there are no environments to select', async () => {
    lookup = Response.json([]);
    const { lastFrame } = remove();
    await vi.waitFor(() => expect(lastFrame()).toContain('No environments found'));
    expect(requests).toEqual([`GET ${path}`]);
  });
});
