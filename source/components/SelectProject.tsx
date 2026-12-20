import React, { useEffect, useState } from 'react';
import { Text } from 'ink';
import SelectInput from 'ink-select-input';
import Spinner from '#src/components/Spinner.js';
import type { ActiveState } from '#src/components/EnvironmentSelection.js';
import { useProjectAPI } from '#src/hooks/useProjectAPI.js';

interface Props {
  accessToken?: string | undefined;
  cookie?: string | null | undefined;
  onComplete: (project: ActiveState) => void;
  onError: (error: string) => void;
}

const SelectProject: React.FC<Props> = ({ accessToken, cookie, onComplete, onError }) => {
  const [projects, setProjects] = useState<ActiveState[]>([]);
  const [loading, setLoading] = useState(true);

  const { getProjects } = useProjectAPI();

  const handleProjectSelect = (project: object) => {
    const selectedProject = project as ActiveState;
    onComplete({ label: selectedProject.label, value: selectedProject.value });
  };

  useEffect(() => {
    const fetchProjects = async () => {
      const { data: fetchedProjects, error } = await getProjects(accessToken, cookie);

      if (error || !fetchedProjects) {
        onError(
          `Failed to load projects. Reason: ${error}. Please check your network connection or credentials and try again.`,
        );
        return;
      }

      if (fetchedProjects.length === 1 && fetchedProjects[0]) {
        onComplete({ label: fetchedProjects[0].name, value: fetchedProjects[0].id });
      }

      setProjects(fetchedProjects.map(project => ({ label: project.name, value: project.id })));
      setLoading(false);
    };

    fetchProjects();

    setLoading(false);
  }, [accessToken, cookie, getProjects, onComplete, onError]);

  return loading ? (
    <Text>
      <Spinner type="dots" /> Loading Projects...
    </Text>
  ) : (
    <>
      <Text>Select a project</Text>
      <SelectInput items={projects} onSelect={handleProjectSelect} />
    </>
  );
};

export default SelectProject;
