import React from 'react';
import { Box, Text } from 'ink';
import type { ComparisonResult } from '#src/components/test/auditTypes.js';
import DifferencesView from '#src/components/test/views/DifferencesView.js';
import ErrorResultView from '#src/components/test/views/ErrorResultView.js';

interface ResultsViewProps {
  results: ComparisonResult[];
  pdpUrl: string;
}

export default function ResultsView({ results, pdpUrl }: ResultsViewProps) {
  const compared = results.filter(result => 'matches' in result);
  const differences = compared.filter(result => !result.matches);
  const errors = results.filter(result => 'error' in result);
  const matches = compared.length - differences.length;
  const noun = compared.length === 1 ? 'log' : 'logs';
  return (
    <Box flexDirection="column">
      <Text>
        Compared {compared.length} audit {noun} against PDP at {pdpUrl}
      </Text>
      <Text>
        Results:{' '}
        <Text color="green">
          {matches} {matches === 1 ? 'match' : 'matches'}
        </Text>
        ,{' '}
        <Text color={differences.length > 0 ? 'red' : 'green'}>
          {differences.length} {differences.length === 1 ? 'difference' : 'differences'}
        </Text>
        {errors.length > 0 && <Text color="yellow">, {errors.length} skipped</Text>}
      </Text>
      {differences.length > 0 && <DifferencesView results={differences} />}
      {errors.map(result => (
        <ErrorResultView key={result.id} result={result} />
      ))}
      {matches > 0 && matches === results.length && (
        <Text color="green">✓ All decisions match!</Text>
      )}
    </Box>
  );
}
