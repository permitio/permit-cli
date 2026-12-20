import React from 'react';
import { Text } from 'ink';
import type { Comparison } from '#src/components/test/auditTypes.js';

interface DifferenceResultViewProps {
  result: Comparison;
}

const DifferenceResultView: React.FC<DifferenceResultViewProps> = ({ result }) => (
  <>
    <Text>Audit log: {result.id}</Text>
    <Text>User: {result.user}</Text>
    <Text>Resource: {result.resource}</Text>
    <Text>Action: {result.action}</Text>
    <Text>Tenant: {result.tenant}</Text>
    <Text>
      Original:{' '}
      <Text color={result.originalDecision ? 'green' : 'red'}>
        {result.originalDecision ? 'ALLOW' : 'DENY'}
      </Text>
      , New:{' '}
      <Text color={result.newDecision ? 'green' : 'red'}>
        {result.newDecision ? 'ALLOW' : 'DENY'}
      </Text>
    </Text>
  </>
);

export default DifferenceResultView;
