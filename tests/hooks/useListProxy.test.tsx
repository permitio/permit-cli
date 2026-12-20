import React from 'react';
import { render } from 'ink-testing-library';
import { Text } from 'ink';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import delay from 'delay';

import { useListProxy } from '#src/hooks/useListProxy.js';

// ——— mocks ———
const mockGet = vi.fn();
const mockApiClient = { GET: mockGet };
const mockAuthClient = vi.fn(() => mockApiClient);
const mockUnAuthClient = vi.fn((_key: string) => mockApiClient);

vi.mock('#src/hooks/useClient.js', () => ({
  __esModule: true,
  default: () => ({
    authenticatedApiClient: mockAuthClient,
    unAuthenticatedApiClient: mockUnAuthClient,
  }),
}));

// ——— test helper ———
function createTestComponent() {
  let hookValues: any = {};
  const Test = () => {
    hookValues = useListProxy();
    return React.createElement(Text, null, '');
  };
  return {
    TestComponent: Test,
    getHook: () => hookValues,
  };
}

describe('useListProxy', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockGet.mockReset();
  });

  it('has initial state: processing + no error + empty list', () => {
    const { TestComponent, getHook } = createTestComponent();
    render(React.createElement(TestComponent, null));
    const hook = getHook();
    expect(hook.status).toBe('processing');
    expect(hook.errorMessage).toBeNull();
    expect(hook.proxies).toEqual([]);
    expect(hook.totalCount).toBe(0);
  });

  it('successfully fetches and maps proxies', async () => {
    const raw = [
      {
        key: 'k1',
        secret: { foo: 'bar' },
        name: 'proxy1',
        mapping_rules: [{ url: '/a', http_method: 'get' as const }],
        auth_mechanism: 'Bearer' as const,
      },
    ];
    mockGet.mockResolvedValue({
      response: { status: 200 },
      data: raw,
      error: null,
    });

    const { TestComponent, getHook } = createTestComponent();
    render(React.createElement(TestComponent, null));

    await getHook().listProxies();
    await delay(20);

    const hook = getHook();
    expect(hook.status).toBe('done');
    expect(hook.errorMessage).toBeNull();
    expect(hook.totalCount).toBe(1);
    expect(hook.proxies).toEqual([
      {
        key: 'k1',
        secret: JSON.stringify(raw[0].secret),
        name: 'proxy1',
        mapping_rules: [
          {
            url: '/a',
            http_method: 'get',
            resource: '',
            headers: {},
            action: undefined,
            priority: undefined,
          },
        ],
        auth_mechanism: 'Bearer',
      },
    ]);
  });

  it('handles API‑side error (result.error)', async () => {
    mockGet.mockResolvedValue({
      response: { status: 200 },
      data: [],
      error: { message: 'API bad' },
    });

    const { TestComponent, getHook } = createTestComponent();
    render(React.createElement(TestComponent, null));

    await getHook().listProxies();
    await delay(20);

    expect(getHook().status).toBe('error');
    expect(getHook().errorMessage).toBe('API bad');
  });

  it('handles unexpected HTTP status', async () => {
    mockGet.mockResolvedValue({
      response: { status: 500 },
      data: [],
      error: null,
    });

    const { TestComponent, getHook } = createTestComponent();
    render(React.createElement(TestComponent, null));

    await getHook().listProxies();
    await delay(20);

    expect(getHook().status).toBe('error');
    expect(getHook().errorMessage).toBe('Unexpected API status code: 500');
  });

  it('catches thrown exceptions', async () => {
    mockGet.mockImplementation(() => {
      throw new Error('Network fail');
    });

    const { TestComponent, getHook } = createTestComponent();
    render(React.createElement(TestComponent, null));

    await getHook().listProxies();
    await delay(20);

    expect(getHook().status).toBe('error');
    expect(getHook().errorMessage).toBe('Network fail');
  });

  it('respects page parameter when fetching', async () => {
    mockGet.mockResolvedValue({
      response: { status: 200 },
      data: [],
      error: null,
    });
    const { TestComponent, getHook } = createTestComponent();
    render(React.createElement(TestComponent, null));

    // Bump to page 2
    getHook().setPage(2);
    await getHook().listProxies();
    await delay(20);

    expect(mockGet).toHaveBeenCalledWith(
      '/v2/facts/{proj_id}/{env_id}/proxy_configs',
      {},
      undefined,
      { page: 2, per_page: 30 },
    );
  });
});
