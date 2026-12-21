import React, { useEffect } from 'react';
import { Text, useStdout } from 'ink';
import Spinner from '#src/components/Spinner.js';
import { useGeneratePolicySnapshot } from '#src/components/test/hooks/usePolicySnapshot.js';
import { CodeSampleComponent } from '#src/components/test/code-samples/CodeSampleComponent.js';

interface GeneratePolicySnapshotProps {
  dryRun: boolean;
  models: string[];
  path?: string | undefined;
  snippet?: 'jest' | 'pytest' | 'vitest' | undefined;
  snippetPath?: string | undefined;
}

export function GeneratePolicySnapshot({
  dryRun,
  models,
  path,
  snippet,
  snippetPath,
}: GeneratePolicySnapshotProps) {
  const filePath = snippet && !path ? 'authz-test.json' : path;
  const { state, error, finalConfig, createdUsers } = useGeneratePolicySnapshot({
    dryRun,
    models,
    path: filePath,
  });

  const { write } = useStdout();
  useEffect(() => {
    if (state === 'done' && !filePath) {
      const output = dryRun
        ? { users: createdUsers, config: finalConfig }
        : { config: finalConfig };
      write(`${JSON.stringify(output)}\n`);
    }
  }, [createdUsers, dryRun, filePath, finalConfig, state, write]);

  useEffect(() => {
    if (error) process.exitCode = 1;
    else if (state === 'done' && !snippet) process.exitCode = 0;
  }, [error, snippet, state]);

  if (error) return <Text color="red">Could not generate policy tests. {error}</Text>;
  if (state !== 'done') {
    return (
      <Text>
        <Spinner type="dots" /> Generating policy checks...
      </Text>
    );
  }
  if (!snippet) return filePath ? <Text>Config saved to {filePath}</Text> : null;
  return (
    <CodeSampleComponent
      framework={snippet}
      configPath={filePath}
      pdpUrl="http://localhost:7766"
      path={snippetPath}
    />
  );
}
