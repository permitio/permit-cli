import React, { useEffect, useState } from 'react';
import { Text, useStdout } from 'ink';
import {
  generateJestSample,
  generatePytestSample,
  generateVitestSample,
} from '#src/utils/codeSnippets.js';
import { saveFile } from '#src/utils/fileSaver.js';
import Spinner from '#src/components/Spinner.js';

const generators = {
  jest: generateJestSample,
  pytest: generatePytestSample,
  vitest: generateVitestSample,
};

interface Props {
  framework: keyof typeof generators;
  configPath?: string | undefined;
  path?: string | undefined;
  pdpUrl?: string;
}

export function CodeSampleComponent({ framework, configPath, path, pdpUrl }: Props) {
  const { write } = useStdout();
  const code = generators[framework](pdpUrl, configPath);
  const [result, setResult] = useState<Awaited<ReturnType<typeof saveFile>>>();

  useEffect(() => {
    if (path) void saveFile(path, code).then(setResult);
    else write(`${code}\n`);
  }, [code, path, write]);

  useEffect(() => {
    if (!path || result) process.exitCode = result?.error ? 1 : 0;
  }, [path, result]);

  if (!path) return null;
  if (result?.error) return <Text color="red">{result.error}</Text>;
  if (result) return <Text>Code sample saved to {path}</Text>;

  return (
    <Text>
      Building <Spinner />
    </Text>
  );
}
