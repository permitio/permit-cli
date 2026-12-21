import React from 'react';
import { Box, Text } from 'ink';
import { listTemplates } from '#src/lib/env/template/utils.js';

export default function ListComponent() {
  return (
    <Box paddingLeft={2} flexDirection="column">
      <Text bold underline>
        Templates List
      </Text>
      {listTemplates().map(name => (
        <Text key={name}>• {name}</Text>
      ))}
    </Box>
  );
}
