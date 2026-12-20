import React from 'react';
import { Box, Newline, Text } from 'ink';
import Spinner from '#src/components/Spinner.js';
import { inspect } from 'util';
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

interface QueryResult {
  result: { result: PolicyItem[] };
  status: number;
}

export default function OPAPolicyComponent({ options }: OpaPolicyProps) {
  const [error, setError] = React.useState<Error | null>(null);
  const [res, setRes] = React.useState<QueryResult>({
    result: { result: [] },
    status: 0,
  });
  const [selection, setSelection] = React.useState<PolicyItem | undefined>();
  const [selectionFilter, setSelectionFilter] = React.useState<string>('');

  const auth = useAuth();

  const queryOPA = async (apiKey: string, path?: string) => {
    const document = path ? `/${path}` : '';
    const response = await fetch(`${options.serverUrl}/v1/policies${document}`, {
      headers: apiKey ? { Authorization: `Bearer ${apiKey}` } : {},
    });
    const data = await response.json();
    setRes({ result: data, status: response.status });
  };

  React.useEffect(() => {
    if (auth.error) {
      setError(new Error(auth.error));
    }
    if (!auth.loading) {
      const performQuery = async () => {
        await queryOPA(auth.authToken);
      };
      performQuery().catch(error_ => setError(error_));
    }
  }, [options.apiKey, options.serverUrl, auth]);

  const policyItems: Option[] = res.result.result.map(i => ({
    label: i.id,
    value: i.id,
  }));

  const fuse = new Fuse(policyItems, {
    keys: ['label', 'id'],
    minMatchCharLength: 0,
  });
  const filtered = fuse.search(selectionFilter).map(i => i.item);
  const view = filtered.length === 0 ? policyItems : filtered;

  const handleSelection = (selectedValue: string) => {
    const selectedPolicy = res.result.result.find(policy => policy.id === selectedValue);
    setSelection(selectedPolicy);
  };

  return (
    <>
      <Text color={'green'}>Listing Policies on Opa Server={options.serverUrl}</Text>
      {res.status === 0 && error === null && <Spinner type="dots" />}
      {res.status === 200 && (
        <>
          {!selection && (
            <>
              <Text>
                Showing {view.length} of {policyItems.length} policies:
              </Text>

              <Box flexDirection="column" gap={1}>
                <TextInput
                  placeholder="Type text to filter list"
                  onSubmit={(value: string) => {
                    const selectedPolicy = res.result.result.find(policy => policy.id === value);
                    setSelection(selectedPolicy);
                  }}
                  onChange={setSelectionFilter}
                  suggestions={policyItems.map(i => i.label)}
                />
              </Box>
              <Box padding={2} flexDirection="column" gap={1}>
                <Select options={policyItems} onChange={handleSelection} />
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
      {error && (
        <Box>
          <Text color="red">Request failed: {JSON.stringify(error)}</Text>
          <Newline />
          <Text>
            {inspect(res, {
              colors: true,
              depth: null,
              maxArrayLength: Infinity,
            })}
          </Text>
        </Box>
      )}
    </>
  );
}
