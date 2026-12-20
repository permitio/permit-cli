import React, { useEffect, useState } from 'react';
import { Text } from 'ink';
import SelectInput from 'ink-select-input';
import Spinner from '#src/components/Spinner.js';
import type { ActiveState } from '#src/components/EnvironmentSelection.js';
import { useEnvironmentApi } from '#src/hooks/useEnvironmentApi.js';

interface Props {
  accessToken?: string | undefined;
  cookie?: string | null | undefined;
  activeProject: ActiveState;
  onComplete: (environment: ActiveState) => void;
  onError: (error: string) => void;
}

const SelectEnvironment: React.FC<Props> = ({
  accessToken,
  cookie,
  onComplete,
  activeProject,
  onError,
}) => {
  const [environments, setEnvironments] = useState<ActiveState[]>([]);
  const [state, setState] = useState<boolean>(true);

  const { getEnvironments } = useEnvironmentApi();

  const handleEnvironmentSelect = (environment: object) => {
    const selectedEnv = environment as ActiveState;
    onComplete({ label: selectedEnv.label, value: selectedEnv.value });
  };

  useEffect(() => {
    const fetchEnvironments = async () => {
      const { data: fetchedEnvironments, error } = await getEnvironments(
        activeProject.value,
        accessToken,
        cookie,
      );

      if (error || !fetchedEnvironments) {
        onError(
          `Failed to load environments for project "${activeProject.label}". Reason: ${error}. Please check your network connection or credentials and try again.`,
        );
        return;
      }

      if (fetchedEnvironments.length === 1 && fetchedEnvironments[0]) {
        onComplete({ label: fetchedEnvironments[0].name, value: fetchedEnvironments[0].id });
      }

      setEnvironments(fetchedEnvironments.map(env => ({ label: env.name, value: env.id })));
    };
    fetchEnvironments();
    setState(false);
  }, [
    accessToken,
    activeProject.label,
    activeProject.value,
    cookie,
    getEnvironments,
    onComplete,
    onError,
  ]);

  return (
    <>
      {state && (
        <Text>
          <Spinner type="dots" /> Loading Environments...
        </Text>
      )}
      {!state && (
        <>
          <Text>Select an environment</Text>
          <SelectInput items={environments} onSelect={handleEnvironmentSelect} />
        </>
      )}
    </>
  );
};

export default SelectEnvironment;
