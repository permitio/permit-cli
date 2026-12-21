import { createHash, randomBytes } from 'node:crypto';
import { createServer } from 'node:http';
import type { IncomingMessage, ServerResponse } from 'node:http';
import type { ChildProcess } from 'node:child_process';
import { platform } from 'node:os';
import open from 'open';
import {
  adoptRegion,
  AUTH0_AUDIENCE,
  AUTH_PERMIT_URL,
  AUTH_REDIRECT_HOST,
  AUTH_REDIRECT_PORT,
  AUTH_REDIRECT_URI,
  DEFAULT_PERMIT_KEYSTORE_ACCOUNT,
  getAuthPermitDomain,
  KEYSTORE_PERMIT_SERVICE_NAME,
  REGION_KEYSTORE_ACCOUNT,
  setRegion,
} from '#src/config.js';
import type { PermitRegion } from '#src/config.js';

// Loading the native keychain is only necessary for stored credentials.
async function keychain() {
  const { default: store } = await import('keytar');
  return store;
}

export enum TokenType {
  APIToken = 'APIToken',
  AccessToken = 'AccessToken',
  Invalid = 'Invalid',
}

export const tokenType = (token: string): TokenType => {
  if (token.length >= 97 && token.startsWith('permit_key_')) {
    return TokenType.APIToken;
  }

  if (/^[\w-]+\.[\w-]+\.[\w-]+$/u.test(token)) {
    return TokenType.AccessToken;
  }

  return TokenType.Invalid;
};

/** Save credentials or reject so callers cannot report a login that did not persist. */
export async function saveAuthToken(token: string): Promise<void> {
  if (tokenType(token) === TokenType.Invalid) {
    throw new Error('Invalid auth token');
  }
  const store = await keychain();
  await store.setPassword(KEYSTORE_PERMIT_SERVICE_NAME, DEFAULT_PERMIT_KEYSTORE_ACCOUNT, token);
}

export const loadAuthToken = async (): Promise<string> => {
  const store = await keychain();
  const token = await store.getPassword(
    KEYSTORE_PERMIT_SERVICE_NAME,
    DEFAULT_PERMIT_KEYSTORE_ACCOUNT,
  );
  if (!token) {
    throw new Error('No token found, use `permit login` command to get an auth token');
  }

  return token;
};

export const cleanAuthToken = async () => {
  const store = await keychain();
  await store.deletePassword(KEYSTORE_PERMIT_SERVICE_NAME, DEFAULT_PERMIT_KEYSTORE_ACCOUNT);
  await store.deletePassword(KEYSTORE_PERMIT_SERVICE_NAME, REGION_KEYSTORE_ACCOUNT);
};

export const saveRegion = async (region: PermitRegion): Promise<void> => {
  const store = await keychain();
  await store.setPassword(KEYSTORE_PERMIT_SERVICE_NAME, REGION_KEYSTORE_ACCOUNT, region);
  setRegion(region);
};

export const loadRegion = async (): Promise<PermitRegion> => {
  const store = await keychain();
  const region = await store.getPassword(KEYSTORE_PERMIT_SERVICE_NAME, REGION_KEYSTORE_ACCOUNT);
  // Throws RetiredRegionError if the saved region was retired (e.g. 'eu').
  // Callers must not swallow that error: falling back to US would send the
  // Old region's credentials to the US endpoints.
  return adoptRegion(region);
};

const CLIENT_ID = 'Pt7rWJ4BYlpELNIdLg6Ciz7KQ2C068C1';
const API_KEY_HINT = 'Run `permit login --api-key <key>` to sign in without a browser.';

function authorizationUrl(verifier: string, state: string, domain: string) {
  const parameters = new URLSearchParams({
    audience: AUTH0_AUDIENCE,
    screen_hint: domain,
    domain,
    auth0Client: Buffer.from(JSON.stringify({ name: 'auth0-react', version: '1.10.2' })).toString(
      'base64',
    ),
    isEAP: 'false',
    response_type: 'code',
    fragment: `domain=${domain}`,
    code_challenge: createHash('sha256').update(verifier).digest('base64url'),
    code_challenge_method: 'S256',
    client_id: CLIENT_ID,
    redirect_uri: AUTH_REDIRECT_URI,
    scope: 'openid profile email',
    state,
  });
  return `${AUTH_PERMIT_URL}/authorize?${parameters.toString()}`;
}

function callbackResult(query: URLSearchParams, state: string) {
  if (query.has('error')) return new Error('Browser login was denied.');
  if (query.get('state') !== state) return new Error('Invalid login state.');
  return query.get('code') || new Error('Missing authorization code.');
}

function authorizationCode(url: string, state: string, signal?: AbortSignal): Promise<string> {
  return new Promise((resolve, reject) => {
    const server = createServer();
    let launcher: ChildProcess | undefined;
    let finished = false;
    let timer = setTimeout(launchFailed, 10_000);

    function finish(result: string | Error) {
      if (finished) return;
      finished = true;
      clearTimeout(timer);
      signal?.removeEventListener('abort', cancel);
      launcher?.off('error', launchFailed);
      launcher?.off('exit', onExit);
      server.off('error', listenFailed);
      server.off('request', onRequest);
      server.off('listening', onListening);
      server.close();
      server.closeAllConnections();
      if (result instanceof Error) reject(result);
      else resolve(result);
    }

    function cancel() {
      finish(new Error('Browser login was aborted.'));
    }

    function launchFailed() {
      finish(new Error(`Could not open a browser. ${API_KEY_HINT}`));
    }

    function onExit(code: number | null) {
      if (code !== 0) launchFailed();
    }

    function listenFailed() {
      finish(new Error(`Cannot listen on ${AUTH_REDIRECT_URI}. ${API_KEY_HINT}`));
    }

    function onRequest(request: IncomingMessage, response: ServerResponse) {
      response.setHeader('Content-Type', 'text/plain');
      if (finished || request.method !== 'GET' || !request.url?.startsWith('/?')) {
        response.statusCode = 404;
        response.end('Not found');
        return;
      }
      const result = callbackResult(new URLSearchParams(request.url.slice(2)), state);
      if (result instanceof Error) {
        response.statusCode = 400;
        response.end('Login failed. Return to the terminal.');
      } else {
        response.end('Return to the terminal to finish signing in.');
      }
      finish(result);
    }

    async function onListening() {
      try {
        const child = await open(url);
        if (finished) return;
        // Some launchers, including PowerShell, can already have exited.
        if (child.exitCode || child.signalCode) {
          launchFailed();
          return;
        }
        launcher = child;
        launcher.once('error', launchFailed);
        launcher.once('exit', onExit);
        clearTimeout(timer);
        timer = setTimeout(() => {
          finish(new Error(`Browser login timed out. ${API_KEY_HINT}`));
        }, 600_000);
      } catch {
        launchFailed();
      }
    }

    signal?.addEventListener('abort', cancel, { once: true });
    server.once('error', listenFailed);
    server.on('request', onRequest);
    server.once('listening', onListening);
    server.listen(AUTH_REDIRECT_PORT, AUTH_REDIRECT_HOST);
  });
}

async function exchangeCode(code: string, verifier: string, signal?: AbortSignal) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 30_000);
  try {
    const response = await fetch(`${AUTH_PERMIT_URL}/oauth/token`, {
      method: 'POST',
      signal: signal ? AbortSignal.any([controller.signal, signal]) : controller.signal,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        grant_type: 'authorization_code',
        client_id: CLIENT_ID,
        code_verifier: verifier,
        code,
        redirect_uri: AUTH_REDIRECT_URI,
      }),
    });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const data: unknown = await response.json();
    if (
      !data ||
      typeof data !== 'object' ||
      !('access_token' in data) ||
      typeof data.access_token !== 'string' ||
      tokenType(data.access_token) !== TokenType.AccessToken
    ) {
      throw new Error('Missing or invalid access token.');
    }
    return data.access_token;
  } catch (error) {
    signal?.throwIfAborted();
    const reason = controller.signal.aborted ? 'timed out' : 'failed';
    throw new Error(`Login token exchange ${reason}. Run \`permit login\` again.`, {
      cause: error,
    });
  } finally {
    clearTimeout(timer);
  }
}

/** Bind the loopback listener before opening the browser and exchange only its callback. */
export async function browserAuth(signal?: AbortSignal): Promise<string> {
  signal?.throwIfAborted();
  const domain = getAuthPermitDomain();
  const { DISPLAY, WAYLAND_DISPLAY, SSH_TTY, SSH_CONNECTION, SSH_CLIENT } = process.env;
  const hasDisplay = DISPLAY?.trim() || WAYLAND_DISPLAY?.trim();
  if (SSH_TTY || SSH_CONNECTION || SSH_CLIENT || (platform() === 'linux' && !hasDisplay)) {
    throw new Error(`Browser login needs a local desktop. ${API_KEY_HINT}`);
  }
  const verifier = randomBytes(32).toString('base64url');
  const state = randomBytes(32).toString('base64url');
  const code = await authorizationCode(authorizationUrl(verifier, state, domain), state, signal);
  return await exchangeCode(code, verifier, signal);
}
