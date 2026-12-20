import { createHash, randomBytes } from 'node:crypto';
import { createServer } from 'node:http';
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
import { URL, URLSearchParams } from 'url';
import { setTimeout } from 'timers';
import { Buffer } from 'buffer';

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

  // TBD add a better JWT validation/verification
  if (token.split('.').length === 3) {
    return TokenType.AccessToken;
  }

  return TokenType.Invalid;
};

export const saveAuthToken = async (token: string): Promise<string> => {
  try {
    if (tokenType(token) === TokenType.Invalid) {
      return 'Invalid auth token';
    }

    const store = await keychain();
    await store.setPassword(KEYSTORE_PERMIT_SERVICE_NAME, DEFAULT_PERMIT_KEYSTORE_ACCOUNT, token);
    return '';
  } catch (error) {
    return error instanceof Error ? error.message : String(error);
  }
};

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

export const authCallbackServer = (verifier: string): Promise<string> =>
  new Promise<string>(resolve => {
    // Define the server logic
    const server = createServer(async (request, res) => {
      // Get the authorization code from the query string
      const url = new URL(request.url!, `http://${request.headers.host}`);
      if (!url.searchParams.has('code')) {
        // TBD add better error handling for error callbacks
        res.statusCode = 200; // Set the response status code
        res.setHeader('Content-Type', 'text/plain'); // Set the content type
        res.end('Authorization code not found in query string\n'); // Send the response
        return;
      }

      const code = url.searchParams.get('code');
      // Send the response
      const data = await fetch(`${AUTH_PERMIT_URL}/oauth/token`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          grant_type: 'authorization_code',
          client_id: 'Pt7rWJ4BYlpELNIdLg6Ciz7KQ2C068C1',
          code_verifier: verifier,
          code,
          redirect_uri: AUTH_REDIRECT_URI,
        }),
      }).then(response => response.json());
      res.statusCode = 200; // Set the response status code
      res.setHeader('Content-Type', 'text/plain'); // Set the content type
      res.end('You can close this page now\n'); // Send the response
      server.close(); // Close the server
      resolve(data.access_token as string); // Resolve the promise
    });

    // Specify the port and host
    // Start the server and listen on the specified port
    server.listen(AUTH_REDIRECT_PORT, AUTH_REDIRECT_HOST);

    setTimeout(() => {
      server.close();
      resolve('');
    }, 600_000);
  });

export const browserAuth = async (): Promise<string> => {
  const verifier = randomBytes(32).toString('base64url');
  const challenge = createHash('sha256').update(verifier).digest('base64url');
  const authPermitDomain = getAuthPermitDomain();
  const parameters = new URLSearchParams({
    audience: AUTH0_AUDIENCE,
    screen_hint: authPermitDomain,
    domain: authPermitDomain,
    auth0Client: Buffer.from(JSON.stringify({ name: 'auth0-react', version: '1.10.2' })).toString(
      'base64',
    ),
    isEAP: 'false',
    response_type: 'code',
    fragment: `domain=${authPermitDomain}`,
    code_challenge: challenge,
    code_challenge_method: 'S256',
    client_id: 'Pt7rWJ4BYlpELNIdLg6Ciz7KQ2C068C1',
    redirect_uri: AUTH_REDIRECT_URI,
    scope: 'openid profile email',
    state: 'bFR2dn5idUhBVDNZYlhlSEFHZnJaSjRFdUhuczdaSlhCSHFDSGtlYXpqbQ==',
  });
  await open(`${AUTH_PERMIT_URL}/authorize?${parameters.toString()}`);
  return verifier;
};
