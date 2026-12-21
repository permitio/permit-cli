import React, { useEffect, useRef, useState } from 'react';
import { Text, useApp, useStdin } from 'ink';
import { TextInput } from '@inkjs/ui';
import SelectInput from 'ink-select-input';
import { useEnvironmentApi } from '#src/hooks/useEnvironmentApi.js';
import { useProjectAPI } from '#src/hooks/useProjectAPI.js';
import { useAuth } from '#src/components/AuthProvider.js';
import { prepareTransfer } from '#src/lib/env/copy/transfer.js';
import type { Prompt, TransferOptions } from '#src/lib/env/copy/transfer.js';
import { migrateData } from '#src/lib/env/migration/index.js';

interface Question extends Prompt {
  answer: (value: string) => void;
}

interface Result {
  lines: string[];
  failed: boolean;
}

export default function CopyComponent(options: TransferOptions) {
  const { scope, authToken } = useAuth();
  const { exit } = useApp();
  const { isRawModeSupported } = useStdin();
  const { getEnvironments, copyEnvironment } = useEnvironmentApi();
  const { getProjects } = useProjectAPI();
  const [question, setQuestion] = useState<Question>();
  const [progress, setProgress] = useState('Checking environments…');
  const [result, setResult] = useState<Result>();
  const started = useRef(false);

  useEffect(() => {
    if (!result) return;
    process.exitCode = result.failed ? 1 : 0;
    exit();
  }, [exit, result]);

  useEffect(() => {
    if (started.current) return;
    started.current = true;

    const ask = (prompt: Prompt) => {
      if (!isRawModeSupported) {
        if (prompt.fallback !== undefined) return Promise.resolve(prompt.fallback);
        throw new Error(prompt.message);
      }
      return new Promise<string>(resolve => {
        setQuestion({
          ...prompt,
          answer(value) {
            setQuestion(undefined);
            resolve(value);
          },
        });
      });
    };

    const run = async () => {
      const lines: string[] = [];
      try {
        const transfer = await prepareTransfer(options, {
          scope,
          ask,
          getProjects,
          getEnvironments,
          copyEnvironment,
          progress: setProgress,
        });
        if (options.mode === 'copy') lines.push('Environment copied successfully.');
        if (options.mode === 'copy' && !options.dataMigration) {
          setResult({ lines, failed: false });
          return;
        }

        setProgress('Migrating environment data…');
        const errors: string[] = [];
        const results = await migrateData({
          ...transfer,
          token: authToken,
          skipUsers: options.skipUsers ?? false,
          skipResources: options.skipResources ?? false,
          onError(message) {
            if (errors.length < 5) errors.push(message);
          },
        });
        lines.push('Data migration summary');
        for (const [kind, counts] of Object.entries(results)) {
          const { success, failed, skipped } = counts;
          const label = kind.replaceAll(/[A-Z]/gu, ' $&').toLowerCase();
          lines.push(`${label}  ${success} succeeded, ${failed} failed, ${skipped} skipped`);
        }
        const failed = Object.values(results).some(counts => counts.failed > 0);
        if (failed) {
          lines.push(...errors, 'Inspect the target before retrying. Successful writes remain.');
        }
        setResult({ lines, failed });
      } catch (error) {
        const message =
          error instanceof Error ? error.message : 'Transfer failed. Check your connection.';
        setResult({ lines: [...lines, message], failed: true });
      }
    };
    void run();
  }, [
    authToken,
    scope,
    getEnvironments,
    getProjects,
    copyEnvironment,
    isRawModeSupported,
    options,
  ]);

  if (result) return <Text>{result.lines.join('\n')}</Text>;
  if (!question) return <Text>{progress}</Text>;

  return (
    <React.Fragment key={question.message}>
      <Text>{question.message}</Text>
      {question.choices ? (
        <SelectInput items={question.choices} onSelect={item => question.answer(item.value)} />
      ) : (
        <TextInput onSubmit={question.answer} />
      )}
    </React.Fragment>
  );
}
