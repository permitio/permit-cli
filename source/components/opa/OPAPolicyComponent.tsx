import React from 'react';
import { Box, Text } from 'ink';
import Spinner from '#src/components/Spinner.js';
import { inspect } from 'node:util';
import { Select, TextInput } from '@inkjs/ui';
import Fuse from 'fuse.js';
import type { OpaPolicyProps } from '#src/commands/opa/policy.js';
import { useAuth } from '#src/components/AuthProvider.js';

interface PolicyItem {
  id: string;
  name?: string;
}

interface Option {
  label: string;
  value: string;
}

export default function OPAPolicyComponent({ options }: OpaPolicyProps) {
  const [error, setError] = React.useState<string>();
  const [policies, setPolicies] = React.useState<PolicyItem[]>();
  const [selection, setSelection] = React.useState<PolicyItem | undefined>();
  const [selectionFilter, setSelectionFilter] = React.useState<string>('');

  const auth = useAuth();

  React.useEffect(() => {
    if (auth.loading) return;
    const queryOPA = async () => {
      try {
        if (auth.error) throw new Error(auth.error);
        const response = await fetch(`${options.serverUrl}/v1/policies`, {
          headers: auth.authToken ? { Authorization: `Bearer ${auth.authToken}` } : {},
        });
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        const data: unknown = await response.json();
        if (
          !data ||
          typeof data !== 'object' ||
          !('result' in data) ||
          !Array.isArray(data.result) ||
          !data.result.every(item => typeof item?.id === 'string')
        ) {
          throw new Error('Invalid OPA policy list');
        }
        setPolicies(data.result);
      } catch (error_) {
        process.exitCode = 1;
        setError(error_ instanceof Error ? error_.message : String(error_));
      }
    };
    void queryOPA();
  }, [options.serverUrl, auth]);

  const policyItems: Option[] = (policies ?? []).map(i => ({
    label: i.id,
    value: i.id,
  }));

  const view = selectionFilter
    ? new Fuse(policyItems, { keys: ['label'] }).search(selectionFilter).map(match => match.item)
    : policyItems;

  const handleSelection = (selectedValue: string) => {
    const selectedPolicy = policies?.find(policy => policy.id === selectedValue);
    setSelection(selectedPolicy);
  };

  return (
    <>
      <Text color={'green'}>Listing Policies on Opa Server={options.serverUrl}</Text>
      {!policies && !error && <Spinner type="dots" />}
      {policies && (
        <>
          {!selection && (
            <>
              <Text>
                Showing {view.length} of {policyItems.length} policies:
              </Text>

              <Box flexDirection="column" gap={1}>
                <TextInput
                  placeholder="Type text to filter list"
                  onSubmit={handleSelection}
                  onChange={setSelectionFilter}
                  suggestions={view.map(i => i.label)}
                />
              </Box>
              <Box padding={2} flexDirection="column" gap={1}>
                {view.length > 0 && <Select options={view} onChange={handleSelection} />}
              </Box>
            </>
          )}
          {Boolean(selection) && (
            <Box flexDirection="column" gap={1}>
              <Text>
                {inspect(selection, {
                  colors: true,
                  depth: null,
                  maxArrayLength: Infinity,
                })}
              </Text>
            </Box>
          )}
        </>
      )}
      {error && <Text color="red">Request failed: {error}</Text>}
    </>
  );
}
