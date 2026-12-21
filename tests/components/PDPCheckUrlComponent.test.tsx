import React from 'react';
import { cleanup, render } from 'ink-testing-library';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import PDPCheckUrlComponent from '#src/components/pdp/PDPCheckUrlComponent.js';
import { options } from '#src/commands/pdp/check-url.js';

const originalExitCode = process.exitCode;
const args = options.parse({ user: 'john@example.com', url: 'https://example.com/api' });

beforeEach(() => {
  vi.stubGlobal('fetch', vi.fn());
});

afterEach(() => {
  cleanup();
  process.exitCode = originalExitCode;
  vi.unstubAllGlobals();
});

describe('PDPCheckUrlComponent', () => {
  it.each([
    [true, '✓ Allowed'],
    [false, '✗ Denied'],
  ] as const)('reports allow=%s as a successful decision', async (allow, decision) => {
    vi.mocked(fetch).mockResolvedValueOnce(Response.json({ allow }));
    const { lastFrame } = render(<PDPCheckUrlComponent options={args} />);
    expect(lastFrame()).toContain('Checking URL permission');
    await vi.waitFor(() => expect(lastFrame()).toContain(decision));
    expect(lastFrame()).toContain('URL: https://example.com/api');
    expect(lastFrame()).toContain('User: john@example.com');
    expect(lastFrame()).toContain('Tenant: default');
    expect(process.exitCode).toBe(originalExitCode);
  });

  it('rejects malformed repeated attributes before contacting the PDP', async () => {
    const userAttributes = ['role:admin', 'malformed'];
    const { lastFrame } = render(<PDPCheckUrlComponent options={{ ...args, userAttributes }} />);
    await vi.waitFor(() => expect(lastFrame()).toContain('Invalid attribute format'));
    expect(fetch).not.toHaveBeenCalled();
    expect(lastFrame()).not.toMatch(/Allowed|Denied/u);
    expect(process.exitCode).toBe(1);
  });

  it.each([
    [
      'HTTP 503',
      Response.json('Failed to connect to PDP', { status: 503 }),
      'Failed to connect to PDP',
    ],
    ['an empty HTTP error', new Response(null, { status: 404 }), 'HTTP 404'],
    ['no content', new Response(null, { status: 204 }), 'Missing or invalid PDP decision'],
    [
      'a non-boolean decision',
      Response.json({ allow: 'false' }),
      'Missing or invalid PDP decision',
    ],
  ] as const)(
    'fails without reporting a decision for %s',
    async (_scenario, response, diagnostic) => {
      vi.mocked(fetch).mockResolvedValueOnce(response);
      const { lastFrame } = render(<PDPCheckUrlComponent options={args} />);
      await vi.waitFor(() => expect(lastFrame()).toContain('Error checking URL permission'));
      expect(lastFrame()).toContain(diagnostic);
      expect(lastFrame()).not.toMatch(/Allowed|Denied/u);
      expect(process.exitCode).toBe(1);
    },
  );
});
