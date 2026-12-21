import { EventEmitter } from 'node:events';
import { createServer } from 'node:http';
import type { Server } from 'node:http';
import { platform } from 'node:os';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import open from 'open';
import { adoptRegion, AUTH_REDIRECT_URI, RetiredRegionError, setRegion } from '#src/config.js';
import { browserAuth } from '#src/lib/auth.js';

vi.mock('node:http', () => ({ createServer: vi.fn() }));
vi.mock('node:os', async original => ({ ...(await original()), platform: vi.fn() }));
vi.mock('open', () => ({ default: vi.fn() }));

// Node's HTTP server and browser launcher emit events using the EventEmitter API.
// oxlint-disable-next-line unicorn/prefer-event-target
const server = Object.assign(new EventEmitter(), {
  listen: vi.fn(),
  close: vi.fn(),
  closeAllConnections: vi.fn(),
});
// oxlint-disable-next-line unicorn/prefer-event-target -- ChildProcess uses EventEmitter.
const launcher = new EventEmitter();
const token = 'synthetic.payload.signature';

beforeEach(() => {
  setRegion('us');
  vi.useFakeTimers();
  for (const name of ['SSH_CLIENT', 'SSH_TTY', 'SSH_CONNECTION', 'DISPLAY', 'WAYLAND_DISPLAY']) {
    vi.stubEnv(name, '');
  }
  vi.mocked(platform).mockReturnValue('darwin');
  vi.mocked(createServer).mockReturnValue(server as unknown as Server);
  vi.mocked(open).mockResolvedValue(launcher as Awaited<ReturnType<typeof open>>);
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(Response.json({ access_token: token })));
});

afterEach(() => {
  setRegion('us');
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.resetAllMocks();
  server.removeAllListeners();
  launcher.removeAllListeners();
});

function start(signal?: AbortSignal) {
  const login = browserAuth(signal);
  expect(server.listen).toHaveBeenCalledOnce();
  expect(open).not.toHaveBeenCalled();
  server.emit('listening');
  const [target] = vi.mocked(open).mock.calls[0]!;
  const url = new URL(target);
  const state = url.searchParams.get('state');
  return { login, url, state };
}

function request(url: string) {
  const response = { end: vi.fn(), setHeader: vi.fn(), statusCode: 200 };
  server.emit('request', { method: 'GET', url }, response);
  expect(response.end).toHaveBeenCalledOnce();
  return response;
}

function expectClosed() {
  expect(server.close).toHaveBeenCalledOnce();
  expect(server.closeAllConnections).toHaveBeenCalledOnce();
  expect(vi.getTimerCount()).toBe(0);
  expect(server.listenerCount('request')).toBe(0);
  expect(server.listenerCount('listening')).toBe(0);
  expect(server.listenerCount('error')).toBe(0);
  expect(launcher.listenerCount('error')).toBe(0);
  expect(launcher.listenerCount('exit')).toBe(0);
}

describe('browser login', () => {
  it.each([
    ['darwin', undefined],
    ['win32', undefined],
    ['linux', 'DISPLAY'],
    ['linux', 'WAYLAND_DISPLAY'],
  ] as const)('listens before opening the browser on %s with %s', async (os, display) => {
    vi.mocked(platform).mockReturnValue(os);
    if (display) vi.stubEnv(display, 'desktop');
    const { login, url, state } = start();
    expect(`${url.origin}${url.pathname}`).toBe('https://auth.permit.io/authorize');
    expect(url.searchParams.get('screen_hint')).toBe('app.permit.io');
    expect(url.searchParams.get('domain')).toBe('app.permit.io');
    expect(url.searchParams.get('audience')).toBe('https://api.permit.io/v1/');
    expect(url.searchParams.get('redirect_uri')).toBe(AUTH_REDIRECT_URI);
    expect(url.searchParams.get('code_challenge_method')).toBe('S256');
    expect(state).toBeTruthy();
    expect(request('/favicon.ico').statusCode).toBe(404);
    expect(request(`/?state=${state}&code=valid`).statusCode).toBe(200);
    await expect(login).resolves.toBe(token);
    expect(fetch).toHaveBeenCalledOnce();
    const [endpoint, init] = vi.mocked(fetch).mock.calls[0]!;
    expect(endpoint).toBe('https://auth.permit.io/oauth/token');
    expect(JSON.parse(String(init?.body))).toMatchObject({
      code: 'valid',
      code_verifier: expect.any(String),
      redirect_uri: AUTH_REDIRECT_URI,
      client_id: url.searchParams.get('client_id'),
    });
    expectClosed();
  });

  it('rejects a retired region before any request', async () => {
    expect(() => adoptRegion('eu')).toThrow(RetiredRegionError);
    await expect(browserAuth()).rejects.toThrow(RetiredRegionError);
    expect(createServer).not.toHaveBeenCalled();
    expect(open).not.toHaveBeenCalled();
  });

  it.each(['SSH_TTY', 'SSH_CONNECTION', 'SSH_CLIENT', undefined])(
    'gives API key guidance before launch on a remote or headless host (%s)',
    async ssh => {
      if (ssh) {
        vi.stubEnv(ssh, 'remote');
        vi.stubEnv('DISPLAY', 'forwarded');
      } else {
        vi.mocked(platform).mockReturnValue('linux');
      }
      await expect(browserAuth()).rejects.toThrow('permit login --api-key');
      expect(createServer).not.toHaveBeenCalled();
      expect(open).not.toHaveBeenCalled();
    },
  );

  it('reports an unavailable port before launching', async () => {
    const login = browserAuth();
    server.emit('error', new Error('EADDRINUSE'));
    await expect(login).rejects.toThrow(/62419.*--api-key/u);
    expect(open).not.toHaveBeenCalled();
    expectClosed();
  });

  it('explains how to continue after a rejected browser launch', async () => {
    vi.mocked(open).mockRejectedValueOnce(new Error('Sensitive launch parameters'));
    const { login } = start();
    await expect(login).rejects.toThrow('permit login --api-key');
    expectClosed();
  });

  it.each(['error', 'exit'])('detects a stale display from a launcher %s', async event => {
    const { login } = start();
    await vi.advanceTimersByTimeAsync(0);
    launcher.emit(event, event === 'error' ? new Error('ENOENT') : 1);
    await expect(login).rejects.toThrow('--api-key');
    expectClosed();
  });

  it('reports a launcher that already exited unsuccessfully', async () => {
    vi.mocked(open).mockResolvedValueOnce({
      exitCode: 1,
    } as Awaited<ReturnType<typeof open>>);
    const { login } = start();
    await expect(login).rejects.toThrow('--api-key');
    expectClosed();
  });

  it('bounds a stalled browser launch', async () => {
    vi.mocked(open).mockReturnValueOnce(new Promise(() => {}));
    const { login } = start();
    const outcome = expect(login).rejects.toThrow('--api-key');
    await vi.advanceTimersByTimeAsync(10_000);
    await outcome;
    expectClosed();
  });

  it('times out instead of submitting an empty token', async () => {
    const { login } = start();
    const outcome = expect(login).rejects.toThrow(/timed out.*--api-key/u);
    await vi.advanceTimersByTimeAsync(600_000);
    await outcome;
    expect(fetch).not.toHaveBeenCalled();
    expectClosed();
  });

  it.each([
    ['error=access_denied', 'denied'],
    ['code=', 'code'],
    ['code=attempt&state=wrong', 'state'],
  ])('stops on a rejected callback (%s)', async (parameters, reason) => {
    const { login, state } = start();
    const query = parameters.includes('state=') ? parameters : `${parameters}&state=${state}`;
    expect(request(`/?${query}`).statusCode).toBe(400);
    await expect(login).rejects.toThrow(reason);
    expect(fetch).not.toHaveBeenCalled();
    expectClosed();
  });

  it.each([
    ['rejected code', () => new Response('private', { status: 401 })],
    ['broken JSON', () => new Response('private')],
    ['missing token', () => Response.json({})],
    ['malformed token', () => Response.json({ access_token: '..' })],
    ['wrong type', () => Response.json({ access_token: 42 })],
    ['empty token', () => Response.json({ access_token: '' })],
    ['offline', () => Promise.reject(new Error('private network details'))],
  ] as const)('reports a failed token exchange for %s', async (_reason, respond) => {
    vi.mocked(fetch).mockImplementationOnce(async () => await respond());
    const { login, state } = start();
    request(`/?state=${state}&code=valid`);
    await expect(login).rejects.toThrow(/token/u);
    expectClosed();
  });

  it('aborts a stalled token exchange', async () => {
    vi.mocked(fetch).mockImplementationOnce(
      (_url, init) =>
        new Promise((_resolve, reject) => {
          init?.signal?.addEventListener('abort', () => reject(new Error('aborted')));
        }),
    );
    const { login, state } = start();
    request(`/?state=${state}&code=valid`);
    const outcome = expect(login).rejects.toThrow(/timed out/u);
    await vi.advanceTimersByTimeAsync(30_000);
    await outcome;
    expectClosed();
  });

  it('avoids launching a browser when cancelled before listening', async () => {
    const controller = new AbortController();
    const login = browserAuth(controller.signal);
    controller.abort();
    server.emit('listening');
    await expect(login).rejects.toThrow(/aborted/iu);
    expect(open).not.toHaveBeenCalled();
    expectClosed();
  });

  it('closes the callback listener on unmount', async () => {
    const controller = new AbortController();
    const { login } = start(controller.signal);
    controller.abort();
    await expect(login).rejects.toThrow(/aborted/iu);
    expect(fetch).not.toHaveBeenCalled();
    expectClosed();
  });
});
