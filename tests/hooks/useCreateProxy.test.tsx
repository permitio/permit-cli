import React from 'react';
import { render } from 'ink-testing-library';
import { Text } from 'ink';
import type { MockInstance } from 'vitest';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import delay from 'delay';

import { useCreateProxy } from '#src/hooks/useCreateProxy.js';
import { validateProxyConfig } from '#src/utils/api/proxy/createutils.js';

// ——— Mocks ———
const mockPost = vi.fn();
const mockApiClient = { POST: mockPost };
const mockAuthClient = vi.fn(() => mockApiClient);
const mockUnAuthClient = vi.fn((_key: string) => mockApiClient);

vi.mock('#src/hooks/useClient.js', () => ({
  default: () => ({
    authenticatedApiClient: mockAuthClient,
    unAuthenticatedApiClient: mockUnAuthClient,
  }),
}));

vi.mock('#src/utils/api/proxy/createutils.js', () => ({
  validateProxyConfig: vi.fn(),
}));

// ——— Test helper ———
function createTestComponent(_projectId?: string, _environmentId?: string, _apiKey?: string) {
  let hookValues: any = {};
  const Test = () => {
    hookValues = useCreateProxy();
    return (
      <Text>{`Status: ${hookValues.status}, Error: ${hookValues.errorMessage ?? 'none'}`}</Text>
    );
  };
  return {
    TestComponent: Test,
    getHook: () => hookValues,
  };
}

describe('useCreateProxy', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockPost.mockReset();
    (validateProxyConfig as unknown as MockInstance).mockImplementation(() => {});
  });

  it('has initial state processing + no error', () => {
    const { TestComponent, getHook } = createTestComponent('proj', 'env');
    render(<TestComponent />);
    const hook = getHook();
    expect(hook.status).toBe('processing');
    expect(hook.errorMessage).toBeNull();
  });

  it('errors when projectId/envId missing', async () => {
    const { TestComponent, getHook } = createTestComponent(undefined, 'env');
    render(<TestComponent />);
    await getHook().createProxy({ key: 'k', mapping_rules: [] });
    await delay(50);
    const hook = getHook();
    expect(hook.status).toBe('error');
    expect(hook.errorMessage).toMatch(/Cannot read properties of undefined/u);
  });

  it('handles validation util throwing', async () => {
    (validateProxyConfig as unknown as MockInstance).mockImplementation(() => {
      throw new Error('Bad payload');
    });
    const { TestComponent, getHook } = createTestComponent('p', 'e');
    render(<TestComponent />);
    await getHook().createProxy({ key: 'k', mapping_rules: [] });
    await delay(50);
    const hook = getHook();
    expect(hook.status).toBe('error');
    expect(hook.errorMessage).toBe('Bad payload');
  });

  it('successfully creates a proxy (2xx)', async () => {
    mockPost.mockResolvedValue({ response: { status: 201 }, error: null });
    const { TestComponent, getHook } = createTestComponent('p', 'e');
    const rendered = render(<TestComponent />);

    await getHook().createProxy({ key: 'k', mapping_rules: [] });
    await delay(50);

    expect(mockPost).toHaveBeenCalled();
    const hook = getHook();
    expect(hook.status).toBe('done');
    expect(hook.errorMessage).toBeNull();

    rendered.rerender(<TestComponent />);
    expect(rendered.lastFrame()).toContain('Status: done');
  });

  it('handles 422 validation errors from API', async () => {
    mockPost.mockResolvedValue({
      response: { status: 422 },
      error: { message: 'Invalid schema' },
    });
    const { TestComponent, getHook } = createTestComponent('p', 'e');
    render(<TestComponent />);

    await getHook().createProxy({ key: 'k', mapping_rules: [] });
    await delay(50);

    const hook = getHook();
    expect(hook.status).toBe('error');
    expect(hook.errorMessage).toBe('Invalid schema');
  });

  it('handles unexpected status codes', async () => {
    mockPost.mockResolvedValue({
      response: { status: 400 },
      error: { foo: 'bar' },
    });
    const { TestComponent, getHook } = createTestComponent('p', 'e');
    render(<TestComponent />);

    await getHook().createProxy({ key: 'k', mapping_rules: [] });
    await delay(50);

    const hook = getHook();
    expect(hook.status).toBe('error');
    expect(hook.errorMessage).toContain('Unexpected API status code: 400: {"foo":"bar"}');
  });

  it('catches thrown Error instances', async () => {
    mockPost.mockImplementation(() => {
      throw new Error('Network fail');
    });
    const { TestComponent, getHook } = createTestComponent('p', 'e');
    render(<TestComponent />);

    await getHook().createProxy({ key: 'k', mapping_rules: [] });
    await delay(50);

    const hook = getHook();
    expect(hook.status).toBe('error');
    expect(hook.errorMessage).toBe('Network fail');
  });

  it('catches non-Error throws', async () => {
    mockPost.mockImplementation(() => {
      // oxlint-disable-next-line no-throw-literal -- Exercise non-Error API failures.
      throw 'String error';
    });
    const { TestComponent, getHook } = createTestComponent('p', 'e');
    render(<TestComponent />);

    await getHook().createProxy({ key: 'k', mapping_rules: [] });
    await delay(50);

    const hook = getHook();
    expect(hook.status).toBe('error');
    expect(hook.errorMessage).toBe('String error');
  });

  it('uses authenticated client regardless of apiKey', async () => {
    mockPost.mockResolvedValue({ response: { status: 200 }, error: null });
    const { TestComponent, getHook } = createTestComponent('p', 'e', 'my-api-key');
    render(<TestComponent />);

    await getHook().createProxy({ key: 'k', mapping_rules: [] });
    await delay(50);

    expect(mockAuthClient).toHaveBeenCalled();
    expect(mockUnAuthClient).not.toHaveBeenCalled();
  });

  it('formatErrorMessage returns input unchanged', () => {
    const { TestComponent, getHook } = createTestComponent('p', 'e');
    render(<TestComponent />);
    const msg = getHook().formatErrorMessage('Some message');
    expect(msg).toBe('Some message');
  });

  it('allows direct state control with setters', async () => {
    const { TestComponent, getHook } = createTestComponent('p', 'e');
    const view = render(<TestComponent />);

    getHook().setStatus('input');
    await delay(20);
    view.rerender(<TestComponent />);
    expect(view.lastFrame()).toContain('Status: input');

    getHook().setErrorMessage('Oops');
    await delay(20);
    view.rerender(<TestComponent />);
    expect(view.lastFrame()).toContain('Error: Oops');
  });
});
