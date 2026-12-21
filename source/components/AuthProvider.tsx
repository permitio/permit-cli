/**
 * AuthProvider: A React context provider for managing authentication and authorization states.
 *
 * This component handles authentication flows, API key validation, and token management.
 */

import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import { Newline, Text, useApp } from 'ink';
import { loadAuthToken, loadRegion } from '#src/lib/auth.js';
import { RetiredRegionError } from '#src/config.js';
import Login from '#src/commands/login.js';
import { useApiKeyApi } from '#src/hooks/useApiKeyApi.js';
import type { ApiKeyCreate, ApiKeyScope } from '#src/hooks/useApiKeyApi.js';
import type { ActiveState } from '#src/components/EnvironmentSelection.js';
import LoginFlow from '#src/components/LoginFlow.js';
import SelectOrganization from '#src/components/SelectOrganization.js';
import SelectProject from '#src/components/SelectProject.js';
import { useAuthApi } from '#src/hooks/useAuthApi.js';
import { globalScopeGetterSetter, globalTokenGetterSetter } from '#src/hooks/useClient.js';

// Loads the saved region. Keychain read failures still default to 'us' (as
// Before), but a retired region such as 'eu' is rethrown so the caller can
// Stop with a clear error instead of silently sending old-region credentials
// To the US endpoints.
export const loadStoredRegion = async (): Promise<void> => {
  try {
    await loadRegion();
  } catch (error) {
    if (error instanceof RetiredRegionError) {
      throw error;
    }
    // Ignore other errors - will default to 'us'
  }
};

// Define the AuthContext type
export interface AuthContextType {
  authToken: string;
  loading: boolean;
  error?: string | null;
  scope: ApiKeyScope;
}

const emptyAuthContext: AuthContextType = {
  authToken: '',
  loading: false,
  error: null,
  scope: {
    organization_id: '',
    project_id: undefined,
    environment_id: undefined,
  },
};

// Create an AuthContext with the correct type
const AuthContext = createContext<AuthContextType | undefined>(undefined);

interface AuthProviderProps {
  readonly children: ReactNode;
  permit_key?: string | null | undefined;
  scope?: 'organization' | 'project' | 'environment';
  skipLogin?: boolean;
}

export function AuthProvider({ children, permit_key: key, scope, skipLogin }: AuthProviderProps) {
  const { validateApiKeyScope, getApiKeyList, getApiKeyById, createApiKey } = useApiKeyApi();

  const { authSwitchOrgs } = useAuthApi();

  const [internalAuthToken, setInternalAuthToken] = useState<string | null>(null);
  const [authToken, setAuthToken] = useState<string>('');
  const [cookie, setCookie] = useState<string | null>(null);
  const [newCookie, setNewCookie] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [state, setState] = useState<
    | 'loading'
    | 'validate'
    | 'creating-key'
    | 'organization'
    | 'project'
    | 'login'
    | 'done'
    | 'skip-login'
  >('loading');
  const [organization, setOrganization] = useState<string | null>(null);
  const [project, setProject] = useState<string | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [currentScope, setCurrentScope] = useState<ApiKeyScope | null | undefined>(null);
  const [keyCreated, setKeyCreated] = useState<boolean>(false);

  const { exit } = useApp();
  useEffect(() => {
    if (error) {
      process.exitCode = 1;
      exit();
    }
  }, [error, exit]);

  useEffect(() => {
    if (state === 'skip-login') {
      setAuthToken(emptyAuthContext.authToken);
      setLoading(emptyAuthContext.loading);
      setCurrentScope(emptyAuthContext.scope);
      setLoading(false);
      setState('done');
    }
  }, [state]);

  // Step 4 If we have collected all the data needed by auth provider we set the state to 'done'
  useEffect(() => {
    if (authToken.length > 0 && currentScope) {
      // Inject the auth token
      globalTokenGetterSetter.tokenSetter(authToken);
      globalScopeGetterSetter.scopeSetter(currentScope);
      setLoading(false);
      setState('done');
    }
  }, [authToken, currentScope]);

  // Step: 1, This useEffect is the heart of AuthProvider, it decides which flow to choose based on the props passed.
  useEffect(() => {
    // Loads the token stored on our system if any, if no token is found or if the scope of the token is not right,
    // We redirect user to login.
    const fetchAuthToken = async (redirect_scope: 'organization' | 'project' | 'login') => {
      try {
        // Load region from storage BEFORE validating API key
        await loadStoredRegion();
      } catch (error_) {
        // A retired region (e.g. 'eu') must stop here, before any request,
        // Instead of falling through to the login flow or to US.
        setError(error_ instanceof Error ? error_.message : String(error_));
        return;
      }

      try {
        const token = await loadAuthToken();
        const {
          valid,
          scope: keyScope,
          error: requestError,
        } = await validateApiKeyScope(
          token,
          redirect_scope === 'login' ? 'environment' : redirect_scope,
        );
        if (requestError || !valid) {
          throw new Error('Invalid token scope, redirecting to login of choice');
        }
        setAuthToken(token);
        setCurrentScope(keyScope);
      } catch {
        if (skipLogin) {
          setState('skip-login');
          return;
        }
        setState(redirect_scope);
      }
    };

    if (state !== 'loading') return;
    if (key) {
      setState('validate');
    } else {
      fetchAuthToken(scope === 'project' || scope === 'organization' ? scope : 'login');
    }
  }, [key, scope, state]);

  // Step 2, Validates the api key and matches it with the scope
  useEffect(() => {
    if (state === 'validate') {
      (async () => {
        // Load region from storage BEFORE validating API key
        try {
          await loadStoredRegion();
        } catch (error_) {
          setError(error_ instanceof Error ? error_.message : String(error_));
          return;
        }

        const {
          valid,
          scope: keyScope,
          error: requestError,
        } = await validateApiKeyScope(key ?? '', scope ?? 'environment').catch(() => ({
          valid: false,
          scope: null,
          error: 'Could not validate the API key. Check your connection and retry.',
        }));
        if (!valid || requestError) {
          setError(requestError?.toString() ?? 'Invalid Key Provided');
        } else {
          setAuthToken(key ?? '');
          setCurrentScope(keyScope);
        }
      })();
    }
  }, [key, scope, state, validateApiKeyScope]);

  const switchActiveOrganization = useCallback(
    async (organization_id: string) => {
      const { headers, error: requestError } = await authSwitchOrgs(
        organization_id,
        internalAuthToken,
        cookie,
      );

      if (requestError) {
        setError(`Error while selecting active workspace: ${requestError}`);
        return;
      }

      const sessionCookie = headers.getSetCookie()[0] ?? '';
      setNewCookie(sessionCookie);
    },
    [authSwitchOrgs, internalAuthToken, cookie],
  );

  // Step 3, if we don't find the key in our system, or if it's invalid we prompt the user to select the respective
  // Organization & project based on the scope, and then finally redirect user to Step 4.
  useEffect(() => {
    if ((state === 'organization' && organization) || (state === 'project' && project)) {
      (async () => {
        const { data: response, error: requestError } = await getApiKeyList(
          state === 'organization' ? 'org' : 'project',
          project,
          internalAuthToken ?? '',
          newCookie,
        );
        if (requestError) {
          setError(`Error while getting api key list ${requestError}`);
          return;
        }

        let cliApiKey = response?.data.find(apiKey => apiKey.name === 'CLI_API_Key');

        if (!cliApiKey && organization) {
          setState('creating-key');
          const body: ApiKeyCreate = {
            organization_id: organization,
            name: 'CLI_API_Key',
            object_type: 'org',
            access_level: 'admin',
            owner_type: 'member',
          };
          if (state === 'project') {
            body.object_type = 'project';
            body.project_id = project ?? '';
          }
          const { data: creationResponse, error: creationError } = await createApiKey(
            body,
            internalAuthToken,
            newCookie,
          );
          if (creationError) {
            setError(`Error while creating Key: ${creationError}`);
          }
          cliApiKey = creationResponse;
          setKeyCreated(true);
        }
        const apiKeyId = cliApiKey?.id ?? '';
        const { data: secret, error: err } = await getApiKeyById(
          apiKeyId,
          internalAuthToken ?? '',
          newCookie,
        );
        if (err) {
          setError(`Error while getting api key by id: ${err}`);
          return;
        }
        setAuthToken(secret?.secret ?? '');
        setCurrentScope({
          organization_id: secret?.organization_id ?? '',
          project_id: secret?.project_id ?? undefined,
          environment_id: secret?.environment_id ?? undefined,
        });
      })();
    }
  }, [
    newCookie,
    getApiKeyById,
    getApiKeyList,
    internalAuthToken,
    organization,
    project,
    state,
    createApiKey,
  ]);

  const handleLoginSuccess = useCallback(
    (
      _organisation: ActiveState,
      _project: ActiveState,
      _environment: ActiveState,
      secret: string,
    ) => {
      setAuthToken(secret);
      setCurrentScope({
        organization_id: _organisation.value,
        project_id: _project.value,
        environment_id: _environment.value,
      });
    },
    [],
  );

  const onLoginSuccess = useCallback((accessToken: string, loginCookie: string) => {
    setInternalAuthToken(accessToken);
    setCookie(loginCookie);
  }, []);

  if (error) return <Text>{error}</Text>;

  return (
    <>
      {state === 'loading' && <Text>Loading Token</Text>}
      {(state === 'organization' || state === 'project') && (
        <>
          {!internalAuthToken && <LoginFlow onSuccess={onLoginSuccess} onError={setError} />}
          {internalAuthToken && cookie && !organization && (
            <SelectOrganization
              accessToken={internalAuthToken}
              onComplete={async selectedOrganization => {
                setOrganization(selectedOrganization.value);
                await switchActiveOrganization(selectedOrganization.value);
              }}
              onError={setError}
              cookie={cookie}
            />
          )}
          {state === 'project' && internalAuthToken && newCookie && organization && !project && (
            <SelectProject
              accessToken={internalAuthToken}
              onComplete={selectedProject => setProject(selectedProject.value)}
              cookie={newCookie}
              onError={setError}
            />
          )}
        </>
      )}
      {state === 'login' && (
        <>
          <Login options={{}} loginSuccess={handleLoginSuccess} />
        </>
      )}
      {state === 'creating-key' && (
        <>
          <Text>CLI_API_Key not found, creating one for you.</Text>
        </>
      )}
      {state === 'done' && ((authToken && currentScope) || (skipLogin && currentScope)) && (
        <>
          {keyCreated && (
            <>
              <Text>
                Created CLI_API_key for the selected scope. This key is protected. Please leave it
                unchanged.
              </Text>
              <Newline />
            </>
          )}
          <AuthContext.Provider
            value={{
              authToken,
              loading,
              error,
              scope: currentScope,
            }}
          >
            {!loading && children}
          </AuthContext.Provider>
        </>
      )}
    </>
  );
}

// Custom hook to access the AuthContext
export const useAuth = (): AuthContextType => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }

  return context;
};
