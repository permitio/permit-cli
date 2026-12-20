import React from 'react';
import { AuthProvider } from '#src/components/AuthProvider.js';
import Graph from '#src/components/GraphCommands.js';
import { object, string } from 'zod';
import type { infer as zInfer } from 'zod';
import { option } from 'pastel';

export const options = object({
  apiKey: string()
    .optional()
    .describe(
      option({
        description: 'The API key for the Permit env, project or Workspace',
      }),
    ),
});

interface Props {
  options: zInfer<typeof options>;
}

export default function graph({ options: args }: Props) {
  return (
    <AuthProvider permit_key={args.apiKey} scope={'environment'}>
      <Graph />
    </AuthProvider>
  );
}
