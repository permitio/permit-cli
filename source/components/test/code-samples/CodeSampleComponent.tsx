import React, { useCallback, useEffect, useState } from 'react';
import { useAuth } from '#src/components/AuthProvider.js';
import { Text } from 'ink';
import {
  generateJestSample,
  generatePytestSample,
  generateVitestSample,
} from '#src/utils/codeSnippets.js';
import { saveFile } from '#src/utils/fileSaver.js';
import Spinner from 'ink-spinner';

interface frameworkProps {
  framework: 'jest' | 'pytest' | 'vitest';
  configPath?: string | undefined;
  path?: string | undefined;
  pdpUrl?: string;
}

export function CodeSampleComponent({ framework, configPath, path, pdpUrl }: frameworkProps) {
  const [code, setCode] = useState<string | undefined>();
  const [state, setState] = useState<'loading' | 'done'>('loading');
  const [error, setError] = useState<string | undefined>();
  const auth = useAuth();

  useEffect(() => {
    if (error || state === 'done') {
      process.exit(1);
    }
  }, [error, state]);

  useEffect(() => {
    if (auth.loading) return;
    if (framework === 'jest') {
      setCode(generateJestSample(pdpUrl, configPath, auth.authToken));
    } else if (framework === 'pytest') {
      setCode(generatePytestSample(pdpUrl, configPath, auth.authToken));
    } else if (framework === 'vitest') {
      setCode(generateVitestSample(pdpUrl, configPath, auth.authToken));
    }
    if (!path) {
      setState('done');
    }
  }, [auth, framework, configPath, path, pdpUrl, state]);

  const saveCodeTOPath = useCallback(async () => {
    const { error: requestError } = await saveFile(path ?? '', code ?? '');
    if (requestError) {
      setError(requestError);
    }
    setState('done');
  }, [code, path]);

  useEffect(() => {
    if (code && path) {
      saveCodeTOPath();
    } else if (code) {
      setState('done');
    }
  }, [code, path, saveCodeTOPath]);

  return (
    <>
      {state === 'loading' && (
        <Text>
          Building <Spinner />
        </Text>
      )}
      {path && state === 'done' && <Text>Code Sample saved to {path}</Text>}
      {state === 'done' && !path && <Text>{code}</Text>}
      {error && <Text>{error}</Text>}
    </>
  );
}
