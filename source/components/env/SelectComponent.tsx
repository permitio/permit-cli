import React, { useEffect, useState } from 'react';
import { Text } from 'ink';
import Spinner from '#src/components/Spinner.js';

import { saveAuthToken } from '#src/lib/auth.js';
import EnvironmentSelection from '#src/components/EnvironmentSelection.js';
import type { ActiveState } from '#src/components/EnvironmentSelection.js';
import { useAuth } from '#src/components/AuthProvider.js';

export default function SelectComponent() {
  const [error, setError] = React.useState<string | null>(null);

  const [state, setState] = useState<'loading' | 'selecting' | 'done'>('loading');
  const [environment, setEnvironment] = useState<string | null>(null);
  const { authToken } = useAuth();

  useEffect(() => {
    if (error || (state === 'done' && environment)) {
      process.exit(error ? 1 : 0);
    }
  }, [error, state, environment]);

  useEffect(() => {
    if (authToken) {
      setState('selecting');
    }
  }, [authToken]);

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
      return;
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
      {!error && authToken && state === 'selecting' && (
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
