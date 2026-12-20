import React, { useEffect, useRef, useState } from 'react';
import { applyTemplate, listTemplates } from '#src/lib/env/template/utils.js';
import SelectInput from 'ink-select-input';
import { Box, Text } from 'ink';
import Spinner from '#src/components/Spinner.js';
import { useAuth } from '#src/components/AuthProvider.js';

interface Props {
  template?: string | undefined;
  onComplete?: (resource: string, action: string) => void;
  onError?: (error: string) => void;
}

export default function ApplyComponent({ template, onComplete, onError }: Props) {
  const { authToken, scope } = useAuth();
  const [selected, setSelected] = useState(template);
  const [result, setResult] = useState<Awaited<ReturnType<typeof applyTemplate>>>();
  const [error, setError] = useState('');
  const started = useRef(false);

  useEffect(() => {
    // Re-rendering the wizard must never repeat a template application.
    if (!selected || started.current) return;
    started.current = true;
    void applyTemplate(selected, authToken, scope).then(setResult, (error_: unknown) => {
      setError(error_ instanceof Error ? error_.message : String(error_));
    });
  }, [selected, authToken, scope]);

  useEffect(() => {
    if (error && onError) {
      onError(error);
      return;
    }
    if (!error && (!result || onComplete)) return;
    const timer = setTimeout(() => process.exit(error ? 1 : 0), 500);
    return () => clearTimeout(timer);
  }, [error, result, onError, onComplete]);

  if (error) return <Text color="red">{error}</Text>;

  if (result) {
    return (
      <Box flexDirection="column">
        <Text color="green">
          {result.completed === 0 ? 'Template already applied.' : 'Template applied successfully.'}
        </Text>
        {onComplete && (
          <Box marginTop={1} flexDirection="column">
            <Text>Press Enter to continue</Text>
            <SelectInput
              items={[{ label: 'Continue', value: 'continue' }]}
              onSelect={() => onComplete(result.resource, result.action)}
            />
          </Box>
        )}
      </Box>
    );
  }

  if (selected) {
    return (
      <Text color="cyan">
        <Spinner type="dots" /> Applying template...
      </Text>
    );
  }

  return (
    <Box flexDirection="column">
      <Text>Select a template to apply immediately to this environment</Text>
      <SelectInput
        items={listTemplates().map(name => ({ label: name, value: name }))}
        onSelect={item => setSelected(item.value)}
      />
    </Box>
  );
}
