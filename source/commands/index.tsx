import React from 'react';
import Gradient from 'ink-gradient';
import { Box, Newline, Text } from 'ink';
import { AuthProvider } from '#src/components/AuthProvider.js';
import EnvironmentInfo from '#src/components/EnvironmentInfo.js';

export default function Index() {
  return (
    <AuthProvider skipLogin={true}>
      <Box borderStyle="single" margin={2} flexDirection="column">
        {Number(process.versions.node.split('.')[0]) < 24 && (
          <Text dimColor>
            Permit CLI requires Node.js 24 or later. Upgrade at https://nodejs.org/en/download
            <Newline count={1} />
          </Text>
        )}
        <Text>
          <Gradient colors={['#FF923F', '#944EEF']}>Permit CLI</Gradient> is a developer swiss army
          knife for fine-grained authorization
        </Text>
        <Text>Run this command with --help for more information</Text>
        <Newline count={1} />
        <EnvironmentInfo />
      </Box>
    </AuthProvider>
  );
}
