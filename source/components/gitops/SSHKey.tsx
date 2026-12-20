import React, { useCallback, useEffect, useState } from 'react';
import { Box, Text } from 'ink';
import TextInput from 'ink-text-input';
import clipboard from 'clipboardy';
import { generateSSHKey } from '#src/lib/gitops/utils.js';

interface Props {
  onSSHKeySubmit: (sshKey: string, sshUrl: string) => void;
  onError: (error: string) => void;
}
const SSHHelperMessage =
  'Go to https://github.com/{{organization}}/{{repository}}/settings/keys/new and create your new SSH key. You can also refer to https://docs.permit.io/integrations/gitops/github#create-a-repository for more details\n';

const SSHKey: React.FC<Props> = ({ onSSHKeySubmit, onError }) => {
  const [sshUrl, setSshUrl] = useState<string>('');
  const [sshKey, setSshKey] = useState<{
    publicKey: string;
    privateKey: string;
  }>({ publicKey: '', privateKey: '' });
  useEffect(() => {
    const key = generateSSHKey();
    setSshKey(key);
    clipboard.writeSync(key.publicKey);
  }, []);
  const handleSSHSubmit = useCallback(
    (selectedSshUrl: string) => {
      if (selectedSshUrl.length <= 1) {
        onError('Please enter a valid SSH URL');
        return;
      }
      const sshRegex = /^git@[a-zA-Z0-9.-]+:[a-zA-Z0-9/_-]+\.git$/u;
      if (!sshRegex.test(selectedSshUrl)) {
        onError('Please enter a valid SSH URL');
        return;
      }
      onSSHKeySubmit(sshKey.privateKey, selectedSshUrl);
    },
    [sshKey, onSSHKeySubmit, onError],
  );

  return (
    <>
      <Box margin={1}>
        <Text>{SSHHelperMessage}</Text>
      </Box>
      <Box margin={1}>
        <Text>SSH Key Generated.</Text>
      </Box>
      <Box>
        <Text>
          {' '}
          Copy The Public Key to Github: {'\n'}
          {sshKey.publicKey}
        </Text>
      </Box>
      <Box margin={1}>
        <Text color={'green'}> Enter the SSH URL of the Repo: </Text>
        <TextInput value={sshUrl} onChange={setSshUrl} onSubmit={handleSSHSubmit} />
      </Box>
    </>
  );
};

export default SSHKey;
