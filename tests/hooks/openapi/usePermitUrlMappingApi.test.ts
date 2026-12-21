import { createElement } from 'react';
import { cleanup, render } from 'ink-testing-library';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { usePermitUrlMappingApi } from '#src/hooks/openapi/usePermitUrlMappingApi.js';

const rule = {
  url: '/documents',
  http_method: 'get',
  action: 'read',
  resource: 'document',
  headers: {},
} as const;

function apply(url: string = rule.url) {
  let submit: ReturnType<typeof usePermitUrlMappingApi>['applyUrlMappings'];
  function Processor() {
    ({ applyUrlMappings: submit } = usePermitUrlMappingApi());
    return null;
  }
  render(createElement(Processor));
  return submit!([{ ...rule, url }]);
}

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('OpenAPI URL mappings', () => {
  it('creates a generated proxy when the key does not exist', async () => {
    const requests: Request[] = [];
    vi.stubGlobal('fetch', (request: Request) => {
      requests.push(request);
      return request.method === 'GET'
        ? new Response(null, { status: 404 })
        : Response.json({}, { status: 201 });
    });
    await apply();
    expect(requests.map(request => request.method)).toEqual(['GET', 'POST']);
    expect(await requests[1]?.json()).toEqual({
      key: 'openapi',
      name: 'OpenAPI Generated Mappings',
      mapping_rules: [rule],
      auth_mechanism: 'Headers',
      secret: {},
    });
  });

  it.each([
    'https://other.example/documents',
    'http://api.example/documents',
    'https://api.example:444/documents',
    '/documents',
  ])('does not reuse configured credentials for a different destination (%s)', async url => {
    const fetch = vi.fn(() =>
      Response.json({
        key: 'openapi',
        name: 'OpenAPI Generated Mappings',
        mapping_rules: [{ ...rule, url: 'https://api.example/current' }],
        auth_mechanism: 'Bearer',
      }),
    );
    vi.stubGlobal('fetch', fetch);
    await expect(apply(url)).rejects.toThrow('New proxy origin');
    expect(fetch).toHaveBeenCalledOnce();
  });

  it.each(['//api.example/documents', 'https://user@api.example/documents', 'invalid'])(
    'rejects an ambiguous or malformed destination before contacting the proxy API (%s)',
    async url => {
      const fetch = vi.fn();
      vi.stubGlobal('fetch', fetch);
      await expect(apply(url)).rejects.toThrow(/origin|destination/u);
      expect(fetch).not.toHaveBeenCalled();
    },
  );

  it('allows a new path on the same origin without changing credentials', async () => {
    const fetch = vi.fn((request: Request) =>
      request.method === 'GET'
        ? Response.json({
            key: 'openapi',
            name: 'OpenAPI Generated Mappings',
            mapping_rules: [{ ...rule, url: 'https://api.example:443/current' }],
            auth_mechanism: 'Bearer',
          })
        : Response.json({}),
    );
    vi.stubGlobal('fetch', fetch);
    await apply('https://api.example/documents');
    expect(fetch.mock.calls.map(([request]) => request.method)).toEqual(['GET', 'PATCH']);
  });

  it('updates the rule set in one request without changing the proxy identity or secret', async () => {
    const stale = { ...rule, url: '/obsolete' };
    const writes: Request[] = [];
    vi.stubGlobal('fetch', (request: Request) => {
      if (request.method === 'GET') {
        return Response.json({
          key: 'openapi',
          mapping_rules: [stale, { ...rule, action: 'old' }],
          name: 'OpenAPI Generated Mappings',
          auth_mechanism: 'Basic',
        });
      }
      writes.push(request);
      return Response.json({});
    });
    await apply();
    expect(writes.map(request => request.method)).toEqual(['PATCH']);
    expect(writes[0]?.url).toMatch(/\/proxy_configs\/openapi$/u);
    expect(await writes[0]?.json()).toEqual({
      mapping_rules: [{ ...stale, should_delete: true }, rule],
    });
  });

  it('does not change a manually configured proxy with the same key', async () => {
    const config = { key: 'openapi', name: 'Customer API', mapping_rules: [rule] };
    const fetch = vi.fn(() => Response.json(config));
    vi.stubGlobal('fetch', fetch);
    await expect(apply()).rejects.toThrow('different proxy');
    expect(fetch).toHaveBeenCalledOnce();
  });

  it.each([403, 500, 200])('stops on an invalid proxy read with HTTP %i', async status => {
    const fetch = vi.fn(() => Response.json({ key: 'another', mapping_rules: [] }, { status }));
    vi.stubGlobal('fetch', fetch);
    await expect(apply()).rejects.toThrow('Failed to read OpenAPI mappings');
    expect(fetch).toHaveBeenCalledOnce();
  });

  it('does not replace a proxy that appeared after the initial read', async () => {
    const fetch = vi
      .fn()
      .mockResolvedValueOnce(new Response(null, { status: 404 }))
      .mockResolvedValueOnce(new Response(null, { status: 409 }));
    vi.stubGlobal('fetch', fetch);
    await expect(apply()).rejects.toThrow('Failed to create OpenAPI mappings: 409');
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it('propagates network failures without retrying the write', async () => {
    const fetch = vi.fn().mockRejectedValue(new Error('offline'));
    vi.stubGlobal('fetch', fetch);
    await expect(apply()).rejects.toThrow('offline');
    expect(fetch).toHaveBeenCalledOnce();
  });
});
