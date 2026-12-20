import React, { useEffect, useState } from 'react';
import { Text } from 'ink';
import Spinner from 'ink-spinner';

import { saveAuthToken } from '#src/lib/auth.js';
import EnvironmentSelection from '#src/components/EnvironmentSelection.js';
import type { ActiveState } from '#src/components/EnvironmentSelection.js';
import { useAuth } from '#src/components/AuthProvider.js';

export default function SelectComponent({ key }: { key: string | undefined }) {
  const [error, setError] = React.useState<string | null>(null);

  const [state, setState] = useState<'loading' | 'selecting' | 'done'>('loading');
  const [environment, setEnvironment] = useState<string | null>(null);
  const [authToken, setAuthToken] = useState<string | undefined>(key);

  const auth = useAuth();

  useEffect(() => {
    if (error || (state === 'done' && environment)) {
      process.exit(1);
    }
  }, [error, state, environment]);

  useEffect(() => {
    if (auth.authToken) {
      setAuthToken(auth.authToken);
      setState('selecting');
    }
  }, [auth.authToken]);

  const onEnvironmentSelectSuccess = async (
    _organisation: ActiveState,
    _project: ActiveState,
    selectedEnvironment: ActiveState,
    secret: string,
  ) => {
    try {
      await saveAuthToken(secret);
    } catch (error_: unknown) {
      setError(error_ instanceof Error ? error_.message : String(error_));
    }
    setEnvironment(selectedEnvironment.label);
    setState('done');
  };

  return (
    <>
      {state === 'loading' && (
        <Text>
          <Spinner type={'dots'} />
          Loading your environment
        </Text>
      )}
      {authToken && state === 'selecting' && (
        <EnvironmentSelection
          accessToken={authToken}
          onComplete={onEnvironmentSelectSuccess}
          onError={setError}
        />
      )}
      {state === 'done' && environment && (
        <Text>Environment: {environment} selected successfully</Text>
      )}
      {error && <Text>{error}</Text>}
    </>
  );
}
