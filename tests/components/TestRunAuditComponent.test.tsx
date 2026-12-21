import React from 'react';
import { cleanup, render } from 'ink-testing-library';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import Audit, { options } from '#src/commands/test/run/audit.js';

const key = `permit_key_${'x'.repeat(98)}`;
const originalExitCode = process.exitCode;
const input = {
  user: { key: 'alex', attributes: { department: 'finance', verified: false } },
  action: 'read',
  resource: {
    type: 'report',
    key: 'quarter:2026:q1',
    tenant: 'north',
    attributes: { amount: 0 },
    context: { path: ['local', 'index'] },
  },
  context: { office: true, network: { level: 3 } },
};
const entry = {
  id: 'log-one',
  user_key: 'alex',
  action: 'read',
  tenant: 'north',
  resource_type: 'report',
  decision: true,
  input,
};

const logs = '/v2/pdps/p/e/audit_logs';
const checks: Request[] = [];
let details: unknown;
let decision: unknown;
let page: unknown;

beforeEach(() => {
  vi.stubEnv('PERMIT_PDP_API_KEY', 'target-fixture');
  vi.spyOn(process, 'exit').mockImplementation(() => undefined as never);
  checks.length = 0;
  page = { data: [entry] };
  decision = { allow: true };
  details = entry;
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: RequestInfo, init?: RequestInit) => {
      const request = new Request(url, init);
      const path = new URL(request.url).pathname;
      if (path === '/v2/api-key/scope') {
        return Response.json({ organization_id: 'o', project_id: 'p', environment_id: 'e' });
      }
      if (path === logs) return Response.json(page);
      if (path === `${logs}/log-one`) return Response.json(details);
      if (path === '/allowed') {
        checks.push(request);
        if (decision instanceof Error) throw decision;
        return decision instanceof Response ? decision : Response.json(decision);
      }
      return new Response(null, { status: 404 });
    }),
  );
});

afterEach(() => {
  cleanup();
  process.exitCode = originalExitCode;
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

async function run() {
  const { lastFrame } = render(<Audit options={options.parse({ apiKey: key })} />);
  await vi.waitFor(() => expect(lastFrame()).toMatch(/Compared|No audit logs|Error:/u));
  return lastFrame();
}

describe('audit replay', () => {
  it.each(['input', 'raw_data', 'context'])(
    'preserves the %s request exactly once',
    async field => {
      const { input: request, ...record } = entry;
      page = { data: [record] };
      details = { ...record, [field]: field === 'raw_data' ? { input: request } : request };
      expect(await run()).toContain('All decisions match');
      expect(checks).toHaveLength(1);
      expect(await checks[0]?.json()).toMatchObject(input);
      expect(process.exitCode).toBe(0);
    },
  );

  it.each([
    [true, true, 0],
    [false, false, 0],
    [true, false, 1],
    [false, true, 1],
  ] as const)('compares %s with %s', async (original, current, code) => {
    details = { ...entry, decision: original };
    page = { data: [details] };
    decision = { allow: current };
    const output = await run();
    expect(output).toContain(code === 0 ? 'All decisions match' : 'Differences found');
    expect(process.exitCode).toBe(code);
    expect(checks).toHaveLength(1);
  });

  it.each([true, false])(
    'uses the PDP allow decision when result defaults to false',
    async original => {
      details = { ...entry, decision: original };
      page = { data: [details] };
      decision = { allow: true, result: false };
      const output = await run();
      expect(output).toContain(original ? 'All decisions match' : 'Differences found');
      expect(process.exitCode).toBe(original ? 0 : 1);
    },
  );

  it.each([{}, null, { allow: 'false' }, { allow: false, result: true }])(
    'never reports a malformed reply as a denial',
    async reply => {
      details = { ...entry, decision: false };
      page = { data: [details] };
      decision = reply;
      const output = await run();
      expect(output).toContain('0 differences');
      expect(output).toContain('Invalid PDP decision');
      expect(output).not.toContain('All decisions match');
      expect(process.exitCode).toBe(2);
    },
  );

  it('reports missing details separately and compares the other decisions', async () => {
    page = { data: [{ ...entry, id: 'missing' }, entry] };
    const output = await run();
    expect(output).toContain('Compared 1');
    expect(output).toContain('HTTP 404');
    expect(output).toContain('missing');
    expect(output).not.toContain('All decisions match');
    expect(process.exitCode).toBe(2);
    expect(checks).toHaveLength(1);
  });

  it('treats an empty selection as inconclusive', async () => {
    page = { data: [], page_count: 0, total_count: 0 };
    expect(await run()).toContain('No audit logs');
    expect(process.exitCode).toBe(2);
    expect(checks).toHaveLength(0);
  });

  it('treats a repeated final page without a total as incomplete', async () => {
    page = { data: [entry], page_count: 2 };
    expect(await run()).toContain('Incomplete audit logs on page 2');
    expect(process.exitCode).toBe(2);
    expect(checks).toHaveLength(0);
  });

  it('reports malformed records without sending them to the PDP', async () => {
    details = { ...entry, input: { ...input, user: null } };
    expect(await run()).toContain('Invalid audit');
    expect(process.exitCode).toBe(2);
    expect(checks).toHaveLength(0);
  });

  it.each([
    [new Response(key, { status: 403 }), 'HTTP 403'],
    [new DOMException(key, 'TimeoutError'), 'timed out'],
    [new TypeError(key), 'PDP'],
  ] as const)('does not print private error details', async (answer, message) => {
    decision = answer;
    const output = await run();
    expect(output).toContain(message);
    expect(output).not.toContain(key);
    expect(process.exitCode).toBe(2);
    expect(checks).toHaveLength(1);
  });
});
