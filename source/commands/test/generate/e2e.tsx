import { resolve } from 'node:path';
import React from 'react';
import { AuthProvider } from '#src/components/AuthProvider.js';
import { GeneratePolicySnapshot } from '#src/components/test/GeneratePolicySnapshot.js';
import zod from 'zod';
import { option } from 'pastel';

export const description = 'Generate policy checks for RBAC, ABAC or both.';

export const options = zod
  .object({
    apiKey: zod
      .string()
      .optional()
      .describe(option({ description: 'Environment API key.' })),
    dryRun: zod
      .boolean()
      .default(false)
      .describe(option({ description: 'Generate checks without creating tenants or users.' })),
    models: zod
      .array(zod.enum(['RBAC', 'ABAC']))
      .min(1)
      .default(['RBAC'])
      .describe(option({ description: 'Select RBAC, ABAC or both.', valueDescription: 'model' })),
    path: zod
      .string()
      .min(1)
      .optional()
      .describe(option({ description: 'Save the generated JSON configuration to this path.' })),
    snippet: zod
      .enum(['jest', 'pytest', 'vitest'])
      .optional()
      .describe(option({ description: 'Generate a test using the saved configuration.' })),
    snippetPath: zod
      .string()
      .min(1)
      .optional()
      .describe(option({ description: 'Save the generated snippet to this path.' })),
  })
  .refine(args => !args.snippetPath || args.snippet, 'Use --snippet with --snippet-path.')
  .refine(
    args =>
      !args.snippetPath || resolve(args.snippetPath) !== resolve(args.path ?? 'authz-test.json'),
    'Choose different paths for the JSON configuration and test snippet.',
  );

interface Props {
  readonly options: zod.infer<typeof options>;
}

export default function E2e({ options: { apiKey, ...args } }: Props) {
  return (
    <AuthProvider scope="environment" permit_key={apiKey}>
      <GeneratePolicySnapshot {...args} />
    </AuthProvider>
  );
}
