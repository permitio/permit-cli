import React, { useEffect, useState } from 'react';
import { Box, Text } from 'ink';
import SelectInput from 'ink-select-input';
import { formatExample, installationCommand } from '#src/utils/init/utils.js';
import Spinner from '#src/components/Spinner.js';

interface Props {
  action: string;
  resource: string;
  user?: {
    userId: string;
    firstName?: string | undefined;
    lastName?: string | undefined;
    email?: string | undefined;
  };
  onComplete: () => void;
  onError: (error: string) => void;
}

const toItem = (label: string, file: string, installation: string) => ({
  key: file,
  label,
  value: { file, installation },
});

const languages = [
  toItem('Node.js', 'example.js', installationCommand.node),
  toItem('Python', 'example.py', installationCommand.python),
  toItem('Java', 'example.java', installationCommand.java),
  toItem('Go', 'example.go', installationCommand.go),
  toItem('Ruby', 'example.rb', installationCommand.ruby),
  toItem('PHP', 'example.php', installationCommand.php),
  toItem('.NET (C#)', 'example.cs', installationCommand.dotnet),
  toItem('C++', 'example.cpp', installationCommand.cpp),
  toItem('Erlang', 'example.erl', installationCommand.erlang),
] as const;

/**
 * Shows text that the user copies. It has no frame, and is as wide as its longest line, because
 * Ink breaks a line that is too long, and a broken line changes the code.
 */
function Copyable({ text }: { text: string }) {
  // A character takes at most two columns.
  const width = 2 * Math.max(...text.split('\n').map(line => line.length));
  return (
    <Box marginY={1} width={width}>
      <Text>{text}</Text>
    </Box>
  );
}

export default function ImplementComponent({ action, resource, user, onComplete, onError }: Props) {
  const [language, setLanguage] = useState(languages[0].value);
  const [error, setError] = useState<string | null>(null);
  const [step, setStep] = useState<'initial' | 'done' | 'error' | 'processing'>('initial');
  const [implementCode, setImplementCode] = useState<string | null>(null);

  useEffect(() => {
    if (step === 'processing') {
      try {
        setImplementCode(formatExample(language.file, action, resource, user));
        setStep('done');
      } catch (error_) {
        const errorMessage = error_ instanceof Error ? error_.message : String(error_);
        setError(errorMessage);
        setStep('error');
        onError(errorMessage);
      }
    }
  }, [step, language, action, resource, user, onError]);

  if (step === 'initial') {
    return (
      <Box flexDirection="column">
        <Text>Implementation Example </Text>
        <Text>Select a Language</Text>
        <SelectInput
          items={[...languages]}
          onSelect={item => {
            setLanguage(item.value);
            setStep('processing');
          }}
        />
      </Box>
    );
  }

  if (step === 'processing') {
    return (
      <Box>
        <Text>
          <Spinner type="dots" /> Loading code sample...
        </Text>
      </Box>
    );
  }

  if (step === 'done' && implementCode) {
    return (
      <Box flexDirection="column">
        <Text bold>Implementation Example ({language.file}):</Text>
        <Box marginTop={1}>
          <Text bold color="yellow">
            Installation:
          </Text>
        </Box>
        <Copyable text={language.installation} />

        <Text>Set PERMIT_API_KEY in the application environment before running this example.</Text>
        <Box marginTop={1}>
          <Text bold color="yellow">
            Code Sample:
          </Text>
        </Box>
        <Copyable text={implementCode} />

        <Box marginTop={1}>
          <SelectInput
            items={[{ label: 'Complete Setup', value: 'complete' }]}
            onSelect={() => {
              onComplete();
            }}
          />
        </Box>
      </Box>
    );
  }

  if (step === 'error') {
    return (
      <Box flexDirection="column">
        <Text color="red">Error: {error}</Text>
      </Box>
    );
  }

  // Fallback
  return null;
}
