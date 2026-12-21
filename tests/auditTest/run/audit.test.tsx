import React from 'react';
import { cleanup, render } from 'ink-testing-library';
import keytar from 'keytar';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import Audit, { options } from '#src/commands/test/run/audit.js';
import { setRegion } from '#src/config.js';

const saved = `permit_key_${'s'.repeat(98)}`;
const source = `permit_key_${'x'.repeat(98)}`;
const target = 'target-key-fixture';
const apiUrl = 'https://stage.example.invalid';
const pdpUrl = 'https://target.example.invalid';
const previous = process.exitCode;
const calls: Request[] = [];
const entry = {
  id: 'log',
  decision: true,
  user_key: 'alex',
  action: 'read',
  resource_type: 'report',
};
let scope: unknown;
let region: string | null;

beforeEach(() => {
  calls.length = 0;
  scope = { organization_id: 'o', project_id: 'p', environment_id: 'e' };
  region = null;
  vi.stubEnv('PERMIT_API_KEY', '');
  vi.stubEnv('PERMIT_PDP_API_KEY', target);
  vi.spyOn(process, 'exit').mockImplementation(() => undefined as never);
  vi.mocked(keytar.getPassword).mockImplementation((_service, account) =>
    Promise.resolve(account === 'PERMIT_REGION' ? region : saved),
  );
  vi.stubGlobal(
    'fetch',
    vi.fn((url: RequestInfo, init?: RequestInit) => {
      const request = new Request(url, init);
      const { pathname } = new URL(request.url);
      calls.push(request);
      if (pathname === '/v2/api-key/scope') {
        return Promise.resolve(scope instanceof Response ? scope : Response.json(scope));
      }
      if (pathname === '/v2/pdps/p/e/audit_logs') {
        return Promise.resolve(Response.json({ data: [entry] }));
      }
      if (pathname === '/v2/pdps/p/e/audit_logs/log') return Promise.resolve(Response.json(entry));
      if (pathname === '/allowed') return Promise.resolve(Response.json({ allow: true }));
      return Promise.resolve(new Response(null, { status: 404 }));
    }),
  );
});

afterEach(() => {
  cleanup();
  process.exitCode = previous;
  setRegion('us');
  vi.restoreAllMocks();
  vi.clearAllMocks();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

async function run(args: Record<string, unknown>) {
  const { lastFrame } = render(<Audit options={options.parse(args)} />);
  await vi.waitFor(() => expect(lastFrame()).toMatch(/Compared|Error:/u));
  expect(lastFrame()).not.toContain(source);
  expect(lastFrame()).not.toContain(target);
  expect(lastFrame()).not.toContain(saved);
  return lastFrame();
}

describe('audit command', () => {
  it('keeps the source key on the selected API for every source request', async () => {
    vi.stubEnv('PERMIT_API_KEY', source);
    expect(await run({ apiUrl, pdpUrl })).toContain('All decisions match');
    expect(calls.map(call => call.url.split('?')[0])).toEqual([
      `${apiUrl}/v2/api-key/scope`,
      `${apiUrl}/v2/pdps/p/e/audit_logs`,
      `${apiUrl}/v2/pdps/p/e/audit_logs/log`,
      `${pdpUrl}/allowed`,
    ]);
    for (const call of calls) {
      const key = call.method === 'POST' ? target : source;
      expect(call.headers.get('authorization')).toBe(`Bearer ${key}`);
      expect(call.redirect).toBe('error');
    }
    expect(keytar.setPassword).not.toHaveBeenCalled();
  });

  it('keeps the saved login on the default API when using an independent target key', async () => {
    expect(await run({ pdpUrl })).toContain('All decisions match');
    expect(calls).toHaveLength(4);
    expect(calls[0]?.url).toBe('https://api.permit.io/v2/api-key/scope');
    expect(calls[1]?.headers.get('authorization')).toBe(`Bearer ${saved}`);
    expect(calls.at(-1)?.headers.get('authorization')).toBe(`Bearer ${target}`);
  });

  it('never sends a saved login to a custom source', async () => {
    expect(await run({ apiUrl })).toContain('PERMIT_API_KEY');
    expect(calls).toHaveLength(0);
    expect(process.exitCode).toBe(2);
  });

  it('requires an explicit credential for a custom remote PDP', async () => {
    delete process.env['PERMIT_PDP_API_KEY'];
    expect(await run({ pdpUrl })).toContain('PERMIT_PDP_API_KEY');
    expect(calls).toHaveLength(0);
    expect(process.exitCode).toBe(2);
  });

  it('never implicitly sends the source environment variable to a remote PDP', async () => {
    vi.stubEnv('PERMIT_API_KEY', source);
    delete process.env['PERMIT_PDP_API_KEY'];
    expect(await run({ pdpUrl })).toContain('PERMIT_PDP_API_KEY');
    expect(calls).toHaveLength(0);
  });

  it('allows an explicitly supplied key for a remote PDP in the same environment', async () => {
    delete process.env['PERMIT_PDP_API_KEY'];
    expect(await run({ apiKey: source, pdpUrl })).toContain('All decisions match');
    expect(calls.at(-1)?.headers.get('authorization')).toBe(`Bearer ${source}`);
  });

  it('supports a single environment key for the local PDP', async () => {
    delete process.env['PERMIT_PDP_API_KEY'];
    expect(await run({ apiKey: source })).toContain('All decisions match');
    expect(calls.at(-1)?.url).toBe('http://localhost:7766/allowed');
    expect(calls.at(-1)?.headers.get('authorization')).toBe(`Bearer ${source}`);
  });

  it('never sends credentials for a retired region', async () => {
    region = 'eu';
    expect(await run({ apiUrl, apiKey: source })).toContain('retired');
    expect(calls).toHaveLength(0);
  });

  it('rejects a project key before requesting logs', async () => {
    scope = { organization_id: 'o', project_id: 'p' };
    expect(await run({ apiKey: source })).toContain('source environment API key');
    expect(calls).toHaveLength(1);
    expect(process.exitCode).toBe(2);
  });

  it('does not echo credentials on failed validation', async () => {
    scope = new Response(source, { status: 401 });
    expect(await run({ apiKey: source })).toContain('HTTP 401');
    expect(calls).toHaveLength(1);
    expect(process.exitCode).toBe(2);
  });

  it.each([
    'http://localhost.example.invalid',
    'https://person:secret@example.invalid',
    'https://example.invalid/?token=secret',
    'https://example.invalid/#secret',
    'file:///tmp/local',
    'not a URL',
  ])('rejects unsafe API and PDP endpoints %s', url => {
    expect(options.safeParse({ apiUrl: url }).success).toBe(false);
    expect(options.safeParse({ pdpUrl: url }).success).toBe(false);
  });

  it.each([0, -1, 0.5])('rejects invalid message limits %s', maxLogs => {
    expect(options.safeParse({ maxLogs }).success).toBe(false);
  });
});
