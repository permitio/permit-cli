import React from 'react';
import { cleanup, render } from 'ink-testing-library';
import { afterEach, describe, expect, it, vi } from 'vitest';
import Stats, { options } from '#src/commands/pdp/stats.js';

const originalExitCode = process.exitCode;
const statsUrl = 'http://127.0.0.1:18700/v2/stats';
const apiKey = 'permit_key_'.concat('a'.repeat(97));

function renderStats(response: Response, top = false) {
  const scope = { organization_id: 'org', project_id: 'project', environment_id: 'env' };
  vi.stubGlobal(
    'fetch',
    vi.fn().mockResolvedValueOnce(Response.json(scope)).mockResolvedValueOnce(response),
  );
  return render(<Stats options={options.parse({ statsUrl, apiKey, top })} />);
}

afterEach(() => {
  cleanup();
  process.exitCode = originalExitCode;
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe('pdp stats', () => {
  it('renders a scoped statistics row', async () => {
    const row = { id: 'local-pdp', active: true, pdp_version: '0.2.37', opa_version: '0.62.1' };
    const { lastFrame } = renderStats(Response.json({ data: [row] }));
    await vi.waitFor(() => expect(lastFrame()).toContain('local-pdp'));
    expect(lastFrame()).toContain('0.2.37');
    expect(lastFrame()).toContain('0.62.1');
    expect(fetch).toHaveBeenLastCalledWith(
      `${statsUrl}/project/env/pdps`,
      expect.objectContaining({ method: 'GET' }),
    );
    expect(process.exitCode).toBe(originalExitCode);
  });

  it('renders an empty result without an Ink error', async () => {
    const { lastFrame } = renderStats(Response.json({ data: [] }));
    await vi.waitFor(() => expect(lastFrame()).toContain('No PDPs configured'));
    expect(process.exitCode).toBe(originalExitCode);
  });

  it('reports a 404 as a failed command and shows the server diagnostic', async () => {
    const { lastFrame } = renderStats(
      Response.json({ detail: 'PDP statistics unavailable' }, { status: 404 }),
    );
    await vi.waitFor(() => expect(lastFrame()).toContain('Request failed'));
    expect(lastFrame()).toContain('PDP statistics unavailable');
    expect(process.exitCode).toBe(1);
  });

  it.each([{}, { data: [null] }])('rejects malformed statistics %j', async body => {
    const { lastFrame } = renderStats(Response.json(body));
    await vi.waitFor(() => expect(lastFrame()).toContain('Invalid PDP statistics response'));
    expect(process.exitCode).toBe(1);
  });

  it('clears a transient error on the next successful --top refresh', async () => {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] });
    const { lastFrame } = renderStats(new Response(null, { status: 503 }), true);
    vi.mocked(fetch).mockResolvedValueOnce(Response.json({ data: [] }));
    await vi.waitFor(() => expect(lastFrame()).toContain('HTTP Error: 503'));
    await vi.advanceTimersByTimeAsync(3000);
    await vi.waitFor(() => expect(lastFrame()).toContain('No PDPs configured'));
    expect(lastFrame()).not.toContain('Request failed');
    expect(process.exitCode).toBe(originalExitCode);
  });
});
