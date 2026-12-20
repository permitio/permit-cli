import React, { useCallback, useEffect, useState } from 'react';
import { Text } from 'ink';
import { TextInput } from '@inkjs/ui';
import { useEnvironmentApi } from '#src/hooks/useEnvironmentApi.js';
import type { EnvironmentCopy } from '#src/hooks/useEnvironmentApi.js';
import EnvironmentSelection from '#src/components/EnvironmentSelection.js';
import type { ActiveState } from '#src/components/EnvironmentSelection.js';
import { cleanKey } from '#src/lib/env/copy/utils.js';
import { useAuth } from '#src/components/AuthProvider.js';

interface Props {
  from?: string | undefined;
  name?: string | undefined;
  description?: string | undefined;
  to?: string | undefined;
  conflictStrategy?: 'fail' | 'overwrite' | undefined;
}

interface EnvCopyBody {
  existingEnvId?: string | null | undefined;
  newEnvKey?: string | null | undefined;
  newEnvName?: string | null | undefined;
  newEnvDescription?: string | null;
  conflictStrategy?: string | null | undefined;
}

export default function CopyComponent({
  from,
  to: envToId,
  name,
  description,
  conflictStrategy,
}: Props) {
  const [error, setError] = React.useState<string | null>(null);
  const [authToken, setAuthToken] = React.useState<string | null>(null);
  const [state, setState] = useState<
    'loading' | 'selecting-env' | 'selecting-name' | 'selecting-description' | 'copying' | 'done'
  >('loading');
  const [projectFrom, setProjectFrom] = useState<string | null | undefined>(null);
  const [envToName, setEnvToName] = useState<string | undefined>(name);
  const [envFrom, setEnvFrom] = useState<string | undefined>(from);
  // Initialize with provided description - crucial to differentiate between undefined and empty string
  const [envToDescription, setEnvToDescription] = useState<string | undefined>(description);

  const { copyEnvironment } = useEnvironmentApi();
  const auth = useAuth();

  useEffect(() => {
    if (auth.error) {
      setError(auth.error);
      return;
    }
    if (!auth.loading) {
      setProjectFrom(auth.scope.project_id);
      setAuthToken(auth.authToken);
    }
  }, [auth]);

  useEffect(() => {
    if (error || state === 'done') {
      process.exit(error ? 1 : 0);
    }
  }, [error, state]);

  useEffect(() => {
    const handleEnvCopy = async (envCopyBody: EnvCopyBody) => {
      let body = {};
      if (envCopyBody.existingEnvId) {
        body = {
          target_env: { existing: envCopyBody.existingEnvId },
        };
      } else if (envCopyBody.newEnvKey && envCopyBody.newEnvName) {
        body = {
          target_env: {
            new: {
              key: cleanKey(envCopyBody.newEnvKey),
              name: envCopyBody.newEnvName,
              description: envCopyBody.newEnvDescription ?? '',
            },
          },
        };
      }
      if (conflictStrategy) {
        body = {
          ...body,
          conflict_strategy: envCopyBody.conflictStrategy ?? 'fail',
        };
      }
      const { error: requestError } = await copyEnvironment(
        projectFrom ?? '',
        envFrom ?? '',
        body as EnvironmentCopy,
      );
      if (requestError) {
        setError(`Error while copying Environment: ${requestError}`);
        return;
      }
      setState('done');
    };

    if (
      ((envToName && conflictStrategy) || envToId) &&
      envFrom &&
      projectFrom &&
      authToken &&
      (envToDescription !== undefined || envToId)
    ) {
      setState('copying');
      handleEnvCopy({
        newEnvKey: envToName,
        newEnvName: envToName,
        newEnvDescription: envToDescription ?? '',
        existingEnvId: envToId,
        conflictStrategy,
      });
    }
  }, [
    authToken,
    conflictStrategy,
    copyEnvironment,
    envFrom,
    envToDescription,
    envToId,
    envToName,
    projectFrom,
  ]);

  const handleEnvFromSelection = useCallback(
    (_organisation_id: ActiveState, _project_id: ActiveState, environment_id: ActiveState) => {
      setEnvFrom(environment_id.value);
    },
    [],
  );

  useEffect(() => {
    if (!envFrom) {
      setState('selecting-env');
    } else if (!envToName && !envToId) {
      setState('selecting-name');
    } else if (envToDescription === undefined && !envToId) {
      setState('selecting-description');
    } else if (envToName && envFrom) {
      // If we have name and source env, and description is defined (even if empty), proceed
      setState('copying');
    }
  }, [envFrom, envToDescription, envToId, envToName]);

  return (
    <>
      {state === 'selecting-env' && authToken && (
        <>
          <Text>Select an existing Environment to copy from.</Text>
          <EnvironmentSelection
            accessToken={authToken}
            cookie={''}
            onComplete={handleEnvFromSelection}
            onError={setError}
          />
        </>
      )}
      {authToken && state === 'selecting-name' && (
        <>
          <Text>Input the new Environment name to copy to.</Text>
          <TextInput
            onSubmit={selectedName => {
              setEnvToName(selectedName);
            }}
            placeholder={'Enter name here...'}
          />
        </>
      )}
      {authToken && state === 'selecting-description' && (
        <>
          <Text>Input the new Environment Description (press Enter to skip).</Text>
          <TextInput
            onSubmit={selectedDescription => {
              setEnvToDescription(selectedDescription);
              setState('copying');
            }}
            placeholder={'Enter description here (optional)...'}
          />
        </>
      )}

      {state === 'done' && <Text>Environment copied successfully</Text>}
      {error && <Text>{error}</Text>}
    </>
  );
}
