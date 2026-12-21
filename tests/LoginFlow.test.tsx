import React from 'react';
import { cleanup, render } from 'ink-testing-library';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import LoginFlow from '#src/components/LoginFlow.js';
import { browserAuth } from '#src/lib/auth.js';

vi.mock('#src/lib/auth.js', async original => ({
  ...(await original()),
  browserAuth: vi.fn(),
}));

const onSuccess = vi.fn();
const onError = vi.fn();

beforeEach(() => {
  vi.stubGlobal('fetch', vi.fn());
});

afterEach(() => {
  cleanup();
  vi.resetAllMocks();
  vi.unstubAllGlobals();
});

describe('LoginFlow', () => {
  it('accepts an API key without opening a browser', async () => {
    const apiKey = `permit_key_${'a'.repeat(97)}`;
    render(<LoginFlow apiKey={apiKey} onSuccess={onSuccess} onError={onError} />);
    await vi.waitFor(() => expect(onSuccess).toHaveBeenCalledExactlyOnceWith(apiKey, ''));
    expect(onError).not.toHaveBeenCalled();
    expect(browserAuth).not.toHaveBeenCalled();
    expect(fetch).not.toHaveBeenCalled();
  });

  it.each(['invalid', ''])(
    'rejects invalid keys without falling back to the browser (%j)',
    async apiKey => {
      render(<LoginFlow apiKey={apiKey} onSuccess={onSuccess} onError={onError} />);
      await vi.waitFor(() => expect(onError).toHaveBeenCalledWith(expect.stringContaining('key')));
      expect(onSuccess).not.toHaveBeenCalled();
      expect(browserAuth).not.toHaveBeenCalled();
      expect(fetch).not.toHaveBeenCalled();
    },
  );

  it('accepts a session cookie returned without a response body', async () => {
    vi.mocked(browserAuth).mockResolvedValue('browser_token');
    vi.mocked(fetch).mockResolvedValue(
      new Response(null, { status: 204, headers: { 'Set-Cookie': 'demo' } }),
    );
    render(<LoginFlow onSuccess={onSuccess} onError={onError} />);
    await vi.waitFor(() =>
      expect(onSuccess).toHaveBeenCalledExactlyOnceWith('browser_token', 'demo'),
    );
  });

  it('creates a Permit session with the token from the browser', async () => {
    vi.mocked(browserAuth).mockResolvedValue('browser_token');
    vi.mocked(fetch).mockResolvedValue(Response.json({}, { headers: { 'Set-Cookie': 'demo' } }));
    render(<LoginFlow onSuccess={onSuccess} onError={onError} />);
    await vi.waitFor(() => {
      expect(onSuccess).toHaveBeenCalledExactlyOnceWith('browser_token', 'demo');
    });
    expect(onError).not.toHaveBeenCalled();
    expect(fetch).toHaveBeenCalledExactlyOnceWith(
      'https://api.permit.io/v2/auth/login',
      expect.objectContaining({
        method: 'POST',
        headers: expect.objectContaining({ Authorization: 'Bearer browser_token' }),
        signal: expect.any(AbortSignal),
      }),
    );
  });

  it('displays browser errors without starting a session', async () => {
    vi.mocked(browserAuth).mockRejectedValue(new Error('Run permit login --api-key'));
    render(<LoginFlow onSuccess={onSuccess} onError={onError} />);
    await vi.waitFor(() => expect(onError).toHaveBeenCalledWith('Run permit login --api-key'));
    expect(onSuccess).not.toHaveBeenCalled();
    expect(fetch).not.toHaveBeenCalled();
  });

  it.each([200, 401])('requires a successful session with a cookie (%s)', async status => {
    vi.mocked(browserAuth).mockResolvedValue('browser_token');
    vi.mocked(fetch).mockResolvedValue(Response.json({ message: 'sensitive details' }, { status }));
    render(<LoginFlow onSuccess={onSuccess} onError={onError} />);
    await vi.waitFor(() =>
      expect(onError).toHaveBeenCalledWith(expect.stringContaining('session')),
    );
    expect(onSuccess).not.toHaveBeenCalled();
    expect(onError.mock.calls[0]?.[0]).not.toContain('sensitive');
  });

  it('cancels browser login on unmount', async () => {
    const pending = Promise.withResolvers<string>();
    vi.mocked(browserAuth).mockReturnValue(pending.promise);
    const { unmount } = render(<LoginFlow onSuccess={onSuccess} onError={onError} />);
    await vi.waitFor(() => expect(browserAuth).toHaveBeenCalledOnce());
    const signal = vi.mocked(browserAuth).mock.calls[0]?.[0];
    unmount();
    await vi.waitFor(() => expect(signal?.aborted).toBe(true));
    pending.resolve('browser_token');
    await pending.promise;
    expect(fetch).not.toHaveBeenCalled();
    expect(onError).not.toHaveBeenCalled();
    expect(onSuccess).not.toHaveBeenCalled();
  });

  it('aborts an unfinished session request on unmount', async () => {
    vi.mocked(browserAuth).mockResolvedValue('browser_token');
    const pending = Promise.withResolvers<Response>();
    vi.mocked(fetch).mockReturnValue(pending.promise);
    const { unmount } = render(<LoginFlow onSuccess={onSuccess} onError={onError} />);
    await vi.waitFor(() => expect(fetch).toHaveBeenCalledOnce());
    const signal = vi.mocked(fetch).mock.calls[0]?.[1]?.signal;
    unmount();
    await vi.waitFor(() => expect(signal?.aborted).toBe(true));
    pending.resolve(Response.json({}, { headers: { 'Set-Cookie': 'demo' } }));
    await pending.promise;
    expect(onError).not.toHaveBeenCalled();
    expect(onSuccess).not.toHaveBeenCalled();
  });
});
