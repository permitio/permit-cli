import React, { useCallback, useEffect, useState } from 'react';
import { Text, useApp } from 'ink';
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

  const { exit } = useApp();

  const onEnvironmentSelectSuccess = useCallback(
    async (
      organisation: ActiveState,
      project: ActiveState,
      selectedEnvironment: ActiveState,
      secret: string,
    ) => {
      try {
        await saveAuthToken(secret);
      } catch {
        setError('Failed to save the API key. Check your system keychain and retry login.');
        return;
      }
      // Replace a retired region only after the new credential has been saved.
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
      setOrganization(organisation.label);
      setEnvironment(selectedEnvironment.label);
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
    } else if (retiredRegion || error || state === 'done') {
      process.exitCode = retiredRegion || error ? 1 : 0;
      exit();
    }
  }, [error, exit, retiredRegion, state]);

  const onLoginSuccess = useCallback((loginToken: string, loginCookie: string) => {
    setAccessToken(loginToken);
    setCookie(loginCookie);
    setState('env');
  }, []);

  if (retiredRegion) {
    return <Text>{EU_REGION_RETIRED_MESSAGE}</Text>;
  }

  if (error) return <Text>{error}</Text>;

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
    </>
  );
}
