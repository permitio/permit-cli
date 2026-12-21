import React, { useEffect, useState } from 'react';
import OpenapiForm from '#src/components/env/openapi/OpenapiForm.js';
import OpenapiResults from '#src/components/env/openapi/OpenapiResults.js';
import { useOpenapiProcessor } from '#src/hooks/openapi/useOpenapiProcessor.js';

interface OpenapiComponentProps {
  specFile?: string | undefined;
}

/**
 * Main component for the OpenAPI spec processing
 *
 * This component coordinates the form, processing, and results display.
 */
export default function OpenapiComponent({
  specFile,
}: OpenapiComponentProps): React.ReactElement | null {
  // State management
  const [status, setStatus] = useState<'init' | 'loading' | 'error' | 'success'>('init');
  const [inputPath, setInputPath] = useState<string>(specFile || '');
  const [error, setError] = useState<string | null>(null);
  const [progress, setProgress] = useState<string>('');
  const [processingDone, setProcessingDone] = useState(false);

  // Get the processor hook
  const { processSpec } = useOpenapiProcessor({
    inputPath,
    setProgress,
    setStatus,
    setError,
    setProcessingDone,
  });

  useEffect(() => {
    if (status === 'error') process.exitCode = 1;
  }, [status]);

  // Handle form submission
  const handleSubmit = () => {
    if (!inputPath) {
      setError('Please enter a valid file path or URL');
      return;
    }

    setStatus('loading');
    setProgress('Starting to process OpenAPI spec...');

    // Process the OpenAPI spec
    processSpec();
  };

  // Run processing when specFile is provided initially
  useEffect(() => {
    if (specFile && status === 'init') {
      setInputPath(specFile);
      setStatus('loading');
      setProgress('Starting to process OpenAPI spec...');
      processSpec();
    }
  }, [specFile, status, processSpec]);

  if (status === 'init') {
    // Even a single render of the input prompt requests raw mode on piped stdin.
    if (specFile) return null;
    return (
      <OpenapiForm inputPath={inputPath} setInputPath={setInputPath} onSubmit={handleSubmit} />
    );
  }

  // For all other states, show the results component
  return (
    <OpenapiResults
      status={status}
      error={error}
      progress={progress}
      processingDone={processingDone}
    />
  );
}
