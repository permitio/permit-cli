import React, { useEffect, useState } from 'react';
import { Box, Text } from 'ink';
import TextInput from 'ink-text-input';
import Spinner from '#src/components/Spinner.js';
import { usePolicyGitReposApi } from '#src/hooks/usePolicyGitReposApi.js';

interface Props {
  projectName: string;
  onRepoKeySubmit: (repoKey: string) => void;
  onError: (error: string) => void;
}

const RepositoryKey: React.FC<Props> = ({ projectName, onRepoKeySubmit, onError }) => {
  const [repoKey, setRepoKey] = useState<string>('');
  const [repolist, setRepoList] = useState<string[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const { getRepoList } = usePolicyGitReposApi();
  useEffect(() => {
    const fetchRepoList = async () => {
      const { data: repos, error } = await getRepoList(projectName);

      if (error) {
        onError(error.toString());
      }

      const tempRepoList = repos?.map(repo => repo.key);
      setRepoList(tempRepoList ?? []);
      setLoading(false);
    };
    fetchRepoList();
  }, [getRepoList, onError, projectName]);

  const handleSubmit = (inputKey: string) => {
    if (repolist.includes(inputKey)) {
      onError('RepositoryKey with this name already exists');
    } else if (inputKey.length <= 1) {
      onError('Repository Key is required');
    } else if (/^[A-Za-z0-9_-]+$/u.test(inputKey)) {
      onRepoKeySubmit(inputKey);
    } else {
      onError(
        'Repository Key should contain only alphanumeric characters, hyphens and underscores',
      );
    }
  };

  return (
    <>
      {loading ? (
        <Spinner type="dots" />
      ) : (
        <Box>
          <Box marginRight={1}>
            <Text> Enter Your RepositoryKey : </Text>
            <TextInput value={repoKey} onChange={setRepoKey} onSubmit={handleSubmit} />
          </Box>
        </Box>
      )}
    </>
  );
};

export default RepositoryKey;
