import React, { useEffect, useState } from 'react';
import type { options } from '#src/commands/init.js';
import type { infer as zInfer } from 'zod';
import { Box, Text } from 'ink';
import Spinner from 'ink-spinner';

import PolicyStepComponent from '#src/components/init/PolicyStepComponent.js';
import DataSetupComponent from '#src/components/init/DataSetupComponent.js';
import EnforceComponent from '#src/components/init/EnforceComponent.js';
import ImplementComponent from '#src/components/init/ImplementComponent.js';

interface Props {
  options: zInfer<typeof options>;
}

export default function InitWizardComponent({ options }: Props) {
  const [overallStep, setOverallStep] = useState<
    'policy' | 'dataSetup' | 'enforce' | 'implement' | 'processing' | 'done' | 'error'
  >('policy');
  const [error, setError] = useState<string | null>(null);
  const [action, setAction] = useState<string>('');
  const [resource, setResource] = useState<string>('');
  const [user, setUser] = useState<{
    userId: string;
    firstName?: string | undefined;
    lastName?: string | undefined;
    email?: string | undefined;
  }>({ userId: '' });
  useEffect(() => {
    if (overallStep === 'error') {
      setTimeout(() => {
        process.exit(1);
      }, 500);
    }
    if (overallStep === 'done') {
      setTimeout(() => {
        process.exit(0);
      }, 500);
    }
  }, [overallStep]);

  if (overallStep === 'policy') {
    return (
      <Box flexDirection={'column'}>
        <PolicyStepComponent
          onComplete={(selectedAction, selectedResource) => {
            setAction(selectedAction);
            setResource(selectedResource);
            setOverallStep('dataSetup');
          }}
          onError={message => {
            setError(message);
            setOverallStep('error');
          }}
        />
      </Box>
    );
  }
  if (overallStep === 'dataSetup') {
    return (
      <Box flexDirection={'column'}>
        <DataSetupComponent
          apiKey={options.apiKey}
          onComplete={selectedUser => {
            setUser(selectedUser);
            setOverallStep('enforce');
          }}
          onError={message => {
            setError(message);
            setOverallStep('error');
          }}
        />
      </Box>
    );
  }

  if (overallStep === 'enforce') {
    return (
      <Box flexDirection={'column'} marginY={1}>
        <EnforceComponent
          onComplete={() => {
            setOverallStep('implement');
          }}
          onError={message => {
            setError(message);
            setOverallStep('error');
          }}
        />
      </Box>
    );
  }
  if (overallStep === 'implement') {
    return (
      <Box flexDirection={'column'}>
        <ImplementComponent
          action={action}
          resource={resource}
          user={user}
          apiKey={options.apiKey}
          onComplete={() => {
            setOverallStep('done');
          }}
          onError={message => {
            setError(message);
            setOverallStep('error');
          }}
        />
      </Box>
    );
  }

  if (overallStep === 'processing') {
    return (
      <Box flexDirection={'column'}>
        <Text>
          Processing... <Spinner type="dots" />
        </Text>
      </Box>
    );
  }

  if (overallStep === 'error') {
    return (
      <Box flexDirection={'column'}>
        <Text color="red">Error: {error}</Text>
      </Box>
    );
  }
  if (overallStep === 'done') {
    return (
      <Box flexDirection={'column'}>
        <Text>Setup Completed!</Text>
      </Box>
    );
  }

  return null;
}
