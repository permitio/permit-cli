import React, { useCallback, useEffect, useState } from 'react';
import { Text } from 'ink';
import { object, string } from 'zod';
import type { infer as zInfer } from 'zod';
import { option } from 'pastel';
import { saveAuthToken, saveRegion } from '#src/lib/auth.js';
import { EU_REGION_RETIRED_MESSAGE, isRetiredRegion, setRegion } from '#src/config.js';
import LoginFlow from '#src/components/LoginFlow.js';
import EnvironmentSelection from '#src/components/EnvironmentSelection.js';
import type { ActiveState } from '#src/components/EnvironmentSelection.js';
import SignupComponent from '#src/components/signup/SignupComponent.js';

export const options = object({
  apiKey: string()
    .optional()
    .describe(
      option({
        description: 'Use API key instead of user authentication',
        alias: 'k',
      }),
    ),
  workspace: string()
    .optional()
    .describe(
      option({
        description: 'Use predefined workspace to Login',
      }),
    ),
  region: string()
    .optional()
    .describe(
      option({
        description: 'Permit region: us (default: us)',
        alias: 'r',
      }),
    ),
});

interface Props {
  readonly options: zInfer<typeof options>;
  loginSuccess?: (
    organisation: ActiveState,
    project: ActiveState,
    environment: ActiveState,
    secret: string,
  ) => void;
}

export default function Login({ options: { apiKey, workspace, region }, loginSuccess }: Props) {
  // A retired region (e.g. 'eu') is rejected before any request is made.
  const retiredRegion = isRetiredRegion(region);

  // Set region IMMEDIATELY before anything else (synchronously)
  if (region === 'us') {
    setRegion(region);
  }

  const [state, setState] = useState<'login' | 'signup' | 'env' | 'done'>('login');
  const [accessToken, setAccessToken] = useState<string>('');
  const [cookie, setCookie] = useState<string>('');
  const [error, setError] = useState<string | null>(null);

  const [organization, setOrganization] = useState<string>('');
  const [environment, setEnvironment] = useState<string>('');

  useEffect(() => {
    if (retiredRegion) {
      setTimeout(() => {
        process.exit(1);
      }, 100);
    }
  }, [retiredRegion]);

  const onEnvironmentSelectSuccess = useCallback(
    async (
      organisation: ActiveState,
      project: ActiveState,
      selectedEnvironment: ActiveState,
      secret: string,
    ) => {
      setOrganization(organisation.label);
      setEnvironment(selectedEnvironment.label);
      await saveAuthToken(secret);
      // Save region to keystore after successful login. 'us' is the only
      // Region, so this also replaces a retired region (e.g. 'eu') left in
      // The keychain by an earlier login.
      try {
        await saveRegion('us');
      } catch (error_) {
        setError(
          `Failed to save the region: ${error_ instanceof Error ? error_.message : String(error_)}`,
        );
        return;
      }
      if (loginSuccess) {
        loginSuccess(organisation, project, selectedEnvironment, secret);
        return;
      }
      setState('done');
    },
    [loginSuccess],
  );

  const onSignupSuccess = useCallback(() => {
    setState('env');
  }, []);

  useEffect(() => {
    if (error === 'NO_ORGANIZATIONS') {
      setState('signup');
      setError(null);
    } else if (error || state === 'done') {
      setTimeout(() => {
        process.exit(1);
      }, 100);
    }
  }, [error, state]);

  const onLoginSuccess = useCallback((loginToken: string, loginCookie: string) => {
    setAccessToken(loginToken);
    setCookie(loginCookie);
    setState('env');
  }, []);

  if (retiredRegion) {
    return <Text>{EU_REGION_RETIRED_MESSAGE}</Text>;
  }

  return (
    <>
      {state === 'login' && (
        <LoginFlow apiKey={apiKey} onSuccess={onLoginSuccess} onError={setError} />
      )}
      {state === 'env' && (
        <EnvironmentSelection
          accessToken={accessToken}
          cookie={cookie}
          onComplete={onEnvironmentSelectSuccess}
          onError={setError}
          workspace={workspace}
        />
      )}
      {state === 'signup' && (
        <>
          <SignupComponent accessToken={accessToken} cookie={cookie} onSuccess={onSignupSuccess} />
        </>
      )}
      {state === 'done' && (
        <Text>
          Logged in to {organization} with selected environment as {environment}
        </Text>
      )}
      {error && state !== 'signup' && <Text>{error}</Text>}
    </>
  );
}
