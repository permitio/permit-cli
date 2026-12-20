import React from 'react';
import { AuthProvider } from '#src/components/AuthProvider.js';
import { option } from 'pastel';
import zod from 'zod';
import type { infer as zInfer } from 'zod';
import InitWizardComponent from '#src/components/init/InitWizardComponent.js';

export const description =
  'A wizard to take users through all the steps, from configuring policy to enforcing it.';

export const options = zod.object({
  apiKey: zod
    .string()
    .optional()
    .describe(option({ description: 'Your Permit.io API key' })),
});

interface Props {
  options: zInfer<typeof options>;
}

export default function Init({ options: args }: Props) {
  return (
    <AuthProvider permit_key={args.apiKey} scope={'environment'}>
      <InitWizardComponent options={args} />
    </AuthProvider>
  );
}
