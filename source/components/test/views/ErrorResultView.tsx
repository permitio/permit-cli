import React from 'react';
import { Text } from 'ink';
import type { ReplayFailure } from '#src/components/test/auditTypes.js';

export default function ErrorResultView({ result }: { result: ReplayFailure }) {
  return (
    <Text color="yellow">
      Audit log {result.id} skipped. {result.error}
    </Text>
  );
}
