import React, { useEffect, useState } from 'react';
import type { FC } from 'react';
import { ConfirmInput, TextInput } from '@inkjs/ui';
import { Newline, Text } from 'ink';
import Spinner from '#src/components/Spinner.js';
import { randomName } from '@scaleway/random-name';
import { useOrganisationApi } from '#src/hooks/useOrganisationApi.js';
import { cleanKey } from '#src/lib/env/copy/utils.js';

interface SignupProp {
  accessToken: string;
  cookie?: string | null;
  onSuccess: () => void;
}

const SignupComponent: FC<SignupProp> = ({ accessToken, cookie, onSuccess }: SignupProp) => {
  const [organizationName, setOrganizationName] = useState(randomName());
  const [error, setError] = useState<string | null>(null);
  const [state, setState] = useState<'confirming' | 'selecting' | 'creating' | 'done'>(
    'confirming',
  );

  useEffect(() => {
    if (state === 'done') {
      onSuccess();
    }
    if (error) {
      setTimeout(() => {
        process.exit(1);
      }, 1000);
    }
  });

  const { createOrg } = useOrganisationApi();

  const handleWorkspaceCreation = async (workspace: string) => {
    const cleanOrgName = cleanKey(workspace);
    setOrganizationName(cleanOrgName);
    const { error: requestError } = await createOrg(
      {
        key: cleanOrgName,
        name: cleanOrgName,
      },
      accessToken,
      cookie,
    );
    if (requestError) {
      setError(requestError.toString());
      return;
    }
    setState('done');
  };

  const handleConfirm = async () => {
    setState('creating');
    await handleWorkspaceCreation(organizationName);
  };

  const handleCancel = () => {
    setState('selecting');
  };

  return (
    <>
      <Text bold>Welcome! Create your Workspace</Text>
      {state === 'confirming' && (
        <>
          <Text>
            Use the default organization name: <Text color="green">{organizationName}</Text>?{' '}
            <ConfirmInput onConfirm={handleConfirm} onCancel={handleCancel} />{' '}
          </Text>
        </>
      )}
      {state === 'selecting' && (
        <>
          <Text>
            Enter your organization name (Default: <Text color="green">{organizationName}</Text>):
          </Text>
          <TextInput
            placeholder="Type your organization name..."
            onSubmit={input => {
              setState('creating');
              handleWorkspaceCreation(input || organizationName);
            }}
          />
        </>
      )}

      {state === 'creating' && (
        <>
          <Text>
            Creating your organization <Spinner />
          </Text>
        </>
      )}

      {state === 'done' && (
        <>
          <Text>Organization: {organizationName} created successfully & Signup successful</Text>
        </>
      )}
      {error && (
        <>
          <Newline />
          <Text color="red">{error}</Text>
        </>
      )}
    </>
  );
};

export default SignupComponent;
