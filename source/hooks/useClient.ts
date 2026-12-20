import type { paths } from '#src/lib/api/v1.js';
import { getCloudPdpUrl, getPermitApiUrl, getPermitOriginUrl } from '#src/config.js';
import type { paths as PdpPaths } from '#src/lib/api/pdp-v1.js';

import createClient from 'openapi-fetch';
import type { Client, FetchResponse, MaybeOptionalInit } from 'openapi-fetch';
import type { PathsWithMethod } from 'openapi-typescript-helpers';
import type { ApiKeyScope } from '#src/hooks/useApiKeyApi.js';
import { useCallback, useMemo } from 'react';

export const globalTokenGetterSetter = (() => {
  let authToken: string | null = null;

  return {
    tokenGetter: () => authToken,
    tokenSetter: (token: string) => {
      authToken = token;
    },
  };
})();

export const globalScopeGetterSetter = (() => {
  let scope: ApiKeyScope | null = null;

  return {
    scopeGetter: () => scope,
    scopeSetter: (_scope: ApiKeyScope) => {
      scope = _scope;
    },
  };
})();

function formatError(error: unknown, useDetail = false): string | null {
  if (!error) return null;
  if (useDetail && typeof error === 'object' && 'detail' in error) return formatError(error.detail);
  return typeof error === 'string' ? error : JSON.stringify(error);
}

const getMethods = (client: Client<paths, `${string}/${string}`>) => {
  const GET = async <
    Path extends PathsWithMethod<paths, 'get'>,
    Init extends MaybeOptionalInit<paths[Path], 'get'>,
  >(
    path: Path,
    path_values?: Omit<paths[Path]['get']['parameters']['path'], 'proj_id' | 'org_id' | 'env_id'>,
    body?: paths[Path]['post'] extends {
      requestBody: { content: { 'application/json': infer B } };
    }
      ? B
      : undefined,
    query?: paths[Path]['get']['parameters']['query'],
  ): Promise<
    Omit<FetchResponse<paths[Path]['get'], Init, 'application/json'>, 'error'> & {
      error: string | null;
    }
  > => {
    const globalScope = globalScopeGetterSetter.scopeGetter();

    // @ts-expect-error Scope parameters are supplied dynamically for each API path.
    const { data, response, error } = await client.GET(path, {
      params: {
        query: query ?? undefined,
        path: path_values
          ? {
              org_id: globalScope?.organization_id,
              proj_id: globalScope?.project_id,
              env_id: globalScope?.environment_id,
              ...path_values,
            }
          : {
              org_id: globalScope?.organization_id,
              proj_id: globalScope?.project_id,
              env_id: globalScope?.environment_id,
            },
      },
      body: body ?? undefined, // Only include if body exists
    });

    return { ...(data === undefined ? {} : { data }), response, error: formatError(error, true) };
  };

  const POST = async <
    Path extends PathsWithMethod<paths, 'post'>,
    Init extends MaybeOptionalInit<paths[Path], 'post'>,
  >(
    path: Path,

    path_values?: Omit<paths[Path]['post']['parameters']['path'], 'proj_id' | 'org_id' | 'env_id'>,
    body?: paths[Path]['post'] extends {
      requestBody: { content: { 'application/json': infer B } };
    }
      ? B
      : undefined,
    query?: paths[Path]['post']['parameters']['query'],
  ): Promise<
    Omit<FetchResponse<paths[Path]['post'], Init, 'application/json'>, 'error'> & {
      error: string | null;
    }
  > => {
    const globalScope = globalScopeGetterSetter.scopeGetter();

    // @ts-expect-error Scope parameters are supplied dynamically for each API path.
    const { data, response, error } = await client.POST(path, {
      params: {
        query: query ?? undefined,
        path: path_values
          ? {
              org_id: globalScope?.organization_id,
              proj_id: globalScope?.project_id,
              env_id: globalScope?.environment_id,
              ...path_values,
            }
          : {
              org_id: globalScope?.organization_id,
              proj_id: globalScope?.project_id,
              env_id: globalScope?.environment_id,
            },
      },
      body: body ?? undefined, // Only include if body exists
    });

    return { ...(data === undefined ? {} : { data }), response, error: formatError(error) };
  };

  const PUT = async <
    Path extends PathsWithMethod<paths, 'put'>,
    Init extends MaybeOptionalInit<paths[Path], 'put'>,
  >(
    path: Path,
    path_values: Omit<paths[Path]['put']['parameters']['path'], 'proj_id' | 'org_id' | 'env_id'>,
    body: paths[Path]['put']['requestBody'],
    query: paths[Path]['put']['parameters']['query'],
  ): Promise<
    Omit<FetchResponse<paths[Path]['put'], Init, 'application/json'>, 'error'> & {
      error: string | null;
    }
  > => {
    const globalScope = globalScopeGetterSetter.scopeGetter();

    // @ts-expect-error Scope parameters are supplied dynamically for each API path.
    const { data, response, error } = await client.PUT(path, {
      params: {
        query: query ?? undefined,
        path: path_values
          ? {
              org_id: globalScope?.organization_id,
              proj_id: globalScope?.project_id,
              env_id: globalScope?.environment_id,
              ...path_values,
            }
          : {
              org_id: globalScope?.organization_id,
              proj_id: globalScope?.project_id,
              env_id: globalScope?.environment_id,
            },
      },
      body: body ?? undefined, // Only include if body exists
    });

    return { ...(data === undefined ? {} : { data }), response, error: formatError(error) };
  };

  const PATCH = async <
    Path extends PathsWithMethod<paths, 'patch'>,
    Init extends MaybeOptionalInit<paths[Path], 'patch'>,
  >(
    path: Path,
    path_values: Omit<paths[Path]['patch']['parameters']['path'], 'proj_id' | 'org_id' | 'env_id'>,
    body?: paths[Path]['patch']['requestBody']['content']['application/json'],
    query?: paths[Path]['patch']['parameters']['query'],
  ): Promise<
    Omit<FetchResponse<paths[Path]['patch'], Init, 'application/json'>, 'error'> & {
      error: string | null;
    }
  > => {
    const globalScope = globalScopeGetterSetter.scopeGetter();

    // @ts-expect-error Scope parameters are supplied dynamically for each API path.
    const { response, error } = await client.PATCH(path, {
      params: {
        query: query ?? undefined,
        path: path_values
          ? {
              org_id: globalScope?.organization_id,
              proj_id: globalScope?.project_id,
              env_id: globalScope?.environment_id,
              ...path_values,
            }
          : {
              org_id: globalScope?.organization_id,
              proj_id: globalScope?.project_id,
              env_id: globalScope?.environment_id,
            },
      },
      body: body ?? undefined, // Only include if body exists
    });

    return {
      response,
      error: formatError(error),
    };
  };

  const DELETE = async <
    Path extends PathsWithMethod<paths, 'delete'>,
    Init extends MaybeOptionalInit<paths[Path], 'delete'>,
  >(
    path: Path,
    path_values: Omit<paths[Path]['delete']['parameters']['path'], 'proj_id' | 'org_id' | 'env_id'>,
    body: paths[Path]['delete']['requestBody'],
    query: paths[Path]['delete']['parameters']['query'],
  ): Promise<
    Omit<FetchResponse<paths[Path]['delete'], Init, 'application/json'>, 'error'> & {
      error: string | null;
    }
  > => {
    const globalScope = globalScopeGetterSetter.scopeGetter();

    // @ts-expect-error Scope parameters are supplied dynamically for each API path.
    const { data, response, error } = await client.DELETE(path, {
      params: {
        query: query ?? undefined,
        path: path_values
          ? {
              org_id: globalScope?.organization_id,
              proj_id: globalScope?.project_id,
              env_id: globalScope?.environment_id,
              ...path_values,
            }
          : {
              org_id: globalScope?.organization_id,
              proj_id: globalScope?.project_id,
              env_id: globalScope?.environment_id,
            },
      },
      body: body ?? undefined, // Only include if body exists
    });

    return { ...(data === undefined ? {} : { data }), response, error: formatError(error) };
  };

  return {
    GET,
    POST,
    PUT,
    DELETE,
    PATCH,
  };
};

const useClient = () => {
  const authenticatedApiClient = useCallback(() => {
    const client = createClient<paths>({
      baseUrl: getPermitApiUrl(),
      headers: {
        Accept: '*/*',
        Origin: getPermitOriginUrl(),
        'Content-Type': 'application/json',
        Authorization: `Bearer ${globalTokenGetterSetter.tokenGetter()}`,
      },
    });
    return getMethods(client);
  }, []);

  const authenticatedPdpClient = useCallback((pdp_url?: string) => {
    const client = createClient<PdpPaths>({
      baseUrl: pdp_url ?? getCloudPdpUrl(),
      headers: {
        Accept: '*/*',
        'Content-Type': 'application/json',
        Authorization: `Bearer ${globalTokenGetterSetter.tokenGetter()}`,
      },
    });

    const GET = async <
      Path extends PathsWithMethod<PdpPaths, 'get'>,
      Init extends MaybeOptionalInit<PdpPaths[Path], 'get'>,
    >(
      path: Path,
      path_values?: Omit<
        PdpPaths[Path]['get']['parameters']['path'],
        'proj_id' | 'org_id' | 'env_id'
      >,
      body?: PdpPaths[Path]['post'] extends {
        requestBody: { content: { 'application/json': infer B } };
      }
        ? B
        : undefined,
      query?: PdpPaths[Path]['get']['parameters']['query'],
    ): Promise<
      Omit<FetchResponse<PdpPaths[Path]['get'], Init, 'application/json'>, 'error'> & {
        error: string | null;
      }
    > => {
      const globalScope = globalScopeGetterSetter.scopeGetter();

      // @ts-expect-error Scope parameters are supplied dynamically for each API path.
      const { data, response, error } = await client.GET(path, {
        params: {
          query: query ?? undefined,
          path: path_values
            ? {
                org_id: globalScope?.organization_id,
                proj_id: globalScope?.project_id,
                env_id: globalScope?.environment_id,
                ...path_values,
              }
            : {
                org_id: globalScope?.organization_id,
                proj_id: globalScope?.project_id,
                env_id: globalScope?.environment_id,
              },
        },
        body: body ?? undefined, // Only include if body exists
      });

      return { ...(data === undefined ? {} : { data }), response, error: formatError(error) };
    };

    const POST = async <
      Path extends PathsWithMethod<PdpPaths, 'post'>,
      Init extends MaybeOptionalInit<PdpPaths[Path], 'post'>,
    >(
      path: Path,

      path_values?: Omit<
        PdpPaths[Path]['post']['parameters']['path'],
        'proj_id' | 'org_id' | 'env_id'
      >,
      body?: PdpPaths[Path]['post'] extends {
        requestBody: { content: { 'application/json': infer B } };
      }
        ? B
        : undefined,
      query?: PdpPaths[Path]['post']['parameters']['query'],
    ): Promise<
      Omit<FetchResponse<PdpPaths[Path]['post'], Init, 'application/json'>, 'error'> & {
        error: string | null;
      }
    > => {
      const globalScope = globalScopeGetterSetter.scopeGetter();

      // @ts-expect-error Scope parameters are supplied dynamically for each API path.
      const { data, response, error } = await client.POST(path, {
        params: {
          query: query ?? undefined,
          path: path_values
            ? {
                org_id: globalScope?.organization_id,
                proj_id: globalScope?.project_id,
                env_id: globalScope?.environment_id,
                ...path_values,
              }
            : {
                org_id: globalScope?.organization_id,
                proj_id: globalScope?.project_id,
                env_id: globalScope?.environment_id,
              },
        },
        body: body ?? undefined, // Only include if body exists
      });

      return { ...(data === undefined ? {} : { data }), response, error: formatError(error) };
    };

    const DELETE = async <
      Path extends PathsWithMethod<PdpPaths, 'delete'>,
      Init extends MaybeOptionalInit<PdpPaths[Path], 'delete'>,
    >(
      path: Path,

      path_values: Omit<
        PdpPaths[Path]['delete']['parameters']['path'],
        'proj_id' | 'org_id' | 'env_id'
      >,
      body: PdpPaths[Path]['delete']['requestBody'],
      query: PdpPaths[Path]['delete']['parameters']['query'],
    ): Promise<
      Omit<FetchResponse<PdpPaths[Path]['delete'], Init, 'application/json'>, 'error'> & {
        error: string | null;
      }
    > => {
      const globalScope = globalScopeGetterSetter.scopeGetter();

      // @ts-expect-error Scope parameters are supplied dynamically for each API path.
      const { data, response, error } = await client.DELETE(path, {
        params: {
          query: query ?? undefined,
          path: path_values
            ? {
                org_id: globalScope?.organization_id,
                proj_id: globalScope?.project_id,
                env_id: globalScope?.environment_id,
                ...path_values,
              }
            : {
                org_id: globalScope?.organization_id,
                proj_id: globalScope?.project_id,
                env_id: globalScope?.environment_id,
              },
        },
        body: body ?? undefined, // Only include if body exists
      });

      return { ...(data === undefined ? {} : { data }), response, error: formatError(error) };
    };

    return {
      GET,
      POST,
      DELETE,
    };
  }, []);

  const unAuthenticatedApiClient = (accessToken?: string | null, cookie?: string | null) => {
    const client = createClient<paths>({
      baseUrl: getPermitApiUrl(),
      headers: {
        Accept: '*/*',
        Origin: getPermitOriginUrl(),
        'Content-Type': 'application/json',
        Authorization: `Bearer ${accessToken}`,
        Cookie: cookie,
      },
    });

    const GET = async <
      Path extends PathsWithMethod<paths, 'get'>,
      Init extends MaybeOptionalInit<paths[Path], 'get'>,
    >(
      path: Path,
      path_values?: paths[Path]['get']['parameters']['path'],
      body?: paths[Path]['post'] extends {
        requestBody: { content: { 'application/json': infer B } };
      }
        ? B
        : undefined,
      query?: paths[Path]['get']['parameters']['query'],
    ): Promise<
      Omit<FetchResponse<paths[Path]['get'], Init, 'application/json'>, 'error'> & {
        error: string | null;
      }
    > => {
      // @ts-expect-error Scope parameters are supplied dynamically for each API path.
      const { data, response, error } = await client.GET(path, {
        params: {
          query: query ?? undefined,
          path: path_values ?? undefined,
        },
        body: body ?? undefined, // Only include if body exists
      });

      return { ...(data === undefined ? {} : { data }), response, error: formatError(error) };
    };

    const POST = async <
      Path extends PathsWithMethod<paths, 'post'>,
      Init extends MaybeOptionalInit<paths[Path], 'post'>,
    >(
      path: Path,

      path_values?: paths[Path]['post']['parameters']['path'],

      body?: paths[Path]['post'] extends {
        requestBody: { content: { 'application/json': infer B } };
      }
        ? B
        : undefined,
      query?: paths[Path]['post']['parameters']['query'],
    ): Promise<
      Omit<FetchResponse<paths[Path]['post'], Init, 'application/json'>, 'error'> & {
        error: string | null;
      }
    > => {
      // @ts-expect-error Scope parameters are supplied dynamically for each API path.
      const { data, response, error } = await client.POST(path, {
        params: {
          query: query ?? undefined,
          path: path_values ?? undefined,
        },
        body: body ?? undefined, // Only include if body exists
      });

      return { ...(data === undefined ? {} : { data }), response, error: formatError(error) };
    };

    const PUT = async <
      Path extends PathsWithMethod<paths, 'put'>,
      Init extends MaybeOptionalInit<paths[Path], 'put'>,
    >(
      path: Path,

      path_values?: paths[Path]['put']['parameters']['path'],

      body?: paths[Path]['put'] extends {
        requestBody: { content: { 'application/json': infer B } };
      }
        ? B
        : undefined,
      query?: paths[Path]['put']['parameters']['query'],
    ): Promise<
      Omit<FetchResponse<paths[Path]['put'], Init, 'application/json'>, 'error'> & {
        error: string | null;
      }
    > => {
      // @ts-expect-error Scope parameters are supplied dynamically for each API path.
      const { data, response, error } = await client.PUT(path, {
        params: {
          query: query ?? undefined,
          path: path_values ?? undefined,
        },
        body: body ?? undefined, // Only include if body exists
      });

      return { ...(data === undefined ? {} : { data }), response, error: formatError(error) };
    };

    const DELETE = async <
      Path extends PathsWithMethod<paths, 'delete'>,
      Init extends MaybeOptionalInit<paths[Path], 'delete'>,
    >(
      path: Path,

      path_values: paths[Path]['delete']['parameters']['path'],

      body: paths[Path]['delete']['requestBody'],
      query: paths[Path]['delete']['parameters']['query'],
    ): Promise<
      Omit<FetchResponse<paths[Path]['delete'], Init, 'application/json'>, 'error'> & {
        error: string | null;
      }
    > => {
      // @ts-expect-error Scope parameters are supplied dynamically for each API path.
      const { data, response, error } = await client.DELETE(path, {
        params: {
          query: query ?? undefined,
          path: path_values ?? undefined,
        },
        body: body ?? undefined, // Only include if body exists
      });

      return { ...(data === undefined ? {} : { data }), response, error: formatError(error) };
    };

    return {
      GET,
      POST,
      DELETE,
      PUT,
    };
  };

  return useMemo(
    () => ({
      authenticatedApiClient,
      authenticatedPdpClient,
      unAuthenticatedApiClient,
    }),
    [authenticatedApiClient, authenticatedPdpClient],
  );
};

export default useClient;
