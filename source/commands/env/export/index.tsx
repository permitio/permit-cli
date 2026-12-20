import React from 'react';
import { option } from 'pastel';
import zod from 'zod';
import { AuthProvider } from '#src/components/AuthProvider.js';
import { ExportContent } from '#src/components/export/ExportContent.js';

export const options = zod.object({
  apiKey: zod
    .string()
    .optional()
    .describe(
      option({
        description: 'API Key to be used for the environment export',
        alias: 'k',
      }),
    ),
  file: zod
    .string()
    .optional()
    .describe(
      option({
        description: 'File path to save the exported HCL content',
        alias: 'f',
      }),
    ),
});

interface Props {
  readonly options: zod.infer<typeof options>;
}

export default function Export({ options: { apiKey, file } }: Props) {
  return (
    <AuthProvider permit_key={apiKey} scope={'environment'}>
      <ExportContent options={{ file }} />
    </AuthProvider>
  );
}
