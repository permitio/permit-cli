import React from 'react';
import { cleanup, render } from 'ink-testing-library';
import { afterEach, describe, expect, it, vi } from 'vitest';
import CheckUrl, { options } from '#src/commands/pdp/check-url.js';

const input = { user: 'john@example.com', url: 'https://example.com/endpoint' };

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('CheckUrl command', () => {
  it('requires both user and URL', () => {
    expect(options.safeParse({ url: input.url }).success).toBe(false);
    expect(options.safeParse({ user: input.user }).success).toBe(false);
  });

  it('uses GET, the default tenant and the local PDP by default', () => {
    expect(options.parse(input)).toMatchObject({
      method: 'GET',
      tenant: 'default',
      pdpUrl: 'http://localhost:7766',
    });
  });

  it('sends a URL check to the --pdp-url parsed by Pastel', async () => {
    const pdpUrl = 'http://127.0.0.1:17766';
    const apiKey = 'permit_key_'.concat('a'.repeat(97));
    const scope = { organization_id: 'org', project_id: 'project', environment_id: 'env' };
    const requests: Request[] = [];
    vi.stubGlobal('fetch', async (request: Request) => {
      if (new URL(request.url).pathname === '/v2/api-key/scope') return Response.json(scope);
      requests.push(request);
      return Response.json({ allow: true });
    });

    const args = options.parse({
      ...input,
      apiKey,
      pdpUrl,
      method: 'POST',
      tenant: 'acme',
      userAttributes: ['role:admin', 'department:sales'],
    });
    const { lastFrame } = render(<CheckUrl options={args} />);
    await vi.waitFor(() => expect(lastFrame()).toContain('Allowed'));
    expect(requests).toHaveLength(1);
    const [request] = requests;
    expect(request?.url).toBe(`${pdpUrl}/allowed_url`);
    expect(request?.method).toBe('POST');
    expect(request?.headers.get('Authorization')).toBe(`Bearer ${apiKey}`);
    expect(await request?.json()).toMatchObject({
      user: { key: input.user, attributes: { role: 'admin', department: 'sales' } },
      url: input.url,
      http_method: 'POST',
      tenant: 'acme',
    });
  });
});
