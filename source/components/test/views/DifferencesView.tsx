import React from 'react';
import { Box, Text } from 'ink';
import type { Comparison } from '#src/components/test/auditTypes.js';
import DifferenceResultView from '#src/components/test/views/DifferenceResultView.js';

interface DifferencesViewProps {
  results: Comparison[];
}

const DifferencesView: React.FC<DifferencesViewProps> = ({ results }) => (
  <Box flexDirection="column" marginBottom={1}>
    <Text bold underline>
      Differences found:
    </Text>
    {results.map(result => (
      <Box key={result.id} flexDirection="column" marginTop={1} paddingLeft={2}>
        <DifferenceResultView result={result} />
      </Box>
    ))}
  </Box>
);

export default DifferencesView;
