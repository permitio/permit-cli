import { option } from 'pastel';
import React from 'react';
import zod from 'zod';
import { AuthProvider } from '#src/components/AuthProvider.js';
import ApplyComponent from '#src/components/env/template/ApplyComponent.js';

export const description = 'Apply a bundled policy template directly through the Permit API.';

export const options = zod.object({
  apiKey: zod
    .string()
    .optional()
    .describe(option({ description: 'Permit environment API key.' })),
  template: zod
    .string()
    .optional()
    .describe(option({ description: 'Apply this template without prompting.' })),
});

interface Props {
  readonly options: zod.infer<typeof options>;
}

export default function Apply({ options: { apiKey, template } }: Props) {
  return (
    <AuthProvider permit_key={apiKey} scope="environment">
      <ApplyComponent template={template} />
    </AuthProvider>
  );
}
