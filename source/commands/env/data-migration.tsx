import React from 'react';
import { option } from 'pastel';
import zod from 'zod';
import type { infer as zInfer } from 'zod';
import { AuthProvider } from '#src/components/AuthProvider.js';
import CopyComponent from '#src/components/env/CopyComponent.js';
import { transferOptions } from '#src/lib/env/copy/options.js';

export const description =
  'Migrate data between environments in one project. Writes cannot be rolled back together.';

export const options = zod.object({
  ...transferOptions,
  source: zod
    .string()
    .optional()
    .describe(
      option({
        description: 'Source environment ID, key or name',
      }),
    ),
  target: zod
    .string()
    .optional()
    .describe(
      option({
        description: 'Target environment ID, key or name',
      }),
    ),
});

interface Props {
  readonly options: zInfer<typeof options>;
}

export default function DataMigration({ options: { apiKey, source, target, ...rest } }: Props) {
  return (
    <AuthProvider permit_key={apiKey} scope="project">
      <CopyComponent {...rest} mode="migrate" from={source} to={target} />
    </AuthProvider>
  );
}
