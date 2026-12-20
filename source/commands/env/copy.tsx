import React from 'react';
import { option } from 'pastel';
import zod from 'zod';
import type { infer as zInfer } from 'zod';
import { AuthProvider } from '#src/components/AuthProvider.js';
import CopyComponent from '#src/components/env/CopyComponent.js';
import { transferOptions } from '#src/lib/env/copy/options.js';

export const description = 'Copy policies to a new or existing environment in one project';

export const options = zod.object({
  ...transferOptions,
  from: zod
    .string()
    .optional()
    .describe(
      option({
        description: 'Source environment ID, key or name',
      }),
    ),
  to: zod
    .string()
    .optional()
    .describe(
      option({
        description:
          'Existing target ID, key or name. Takes precedence over --name and --description.',
      }),
    ),
  name: zod
    .string()
    .optional()
    .describe(
      option({
        description: 'Name of the new environment',
      }),
    ),
  description: zod
    .string()
    .optional()
    .describe(
      option({
        description: 'Description of the new environment',
      }),
    ),
  dataMigration: zod
    .boolean()
    .optional()
    .describe(
      option({
        description:
          'Migrate data after copying policies. Data writes cannot be rolled back together.',
      }),
    ),
});

interface Props {
  readonly options: zInfer<typeof options>;
}

export default function Copy({ options: { apiKey, ...rest } }: Props) {
  return (
    <AuthProvider permit_key={apiKey} scope="project">
      <CopyComponent {...rest} mode="copy" />
    </AuthProvider>
  );
}
