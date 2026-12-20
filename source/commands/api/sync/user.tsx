import React from 'react';
import { AuthProvider } from '#src/components/AuthProvider.js';
import { array, object, string, union } from 'zod';
import type { infer as zInfer } from 'zod';
import { option } from 'pastel';
import APISyncUserComponent from '#src/components/api/sync/APISyncUserComponent.js';

export const description = 'This is a simple command which syncs the user to the Permit.io';
export const options = object({
  apiKey: string()
    .optional()
    .describe(
      option({
        description: 'Your Permit.io API key',
      }),
    ),
  key: string()
    .describe(
      option({
        description: 'Unique id by which Permit.io identify the user for permission checks.',
        alias: 'userId',
      }),
    )
    .optional(),
  email: string()
    .describe(
      option({
        description: 'Email of the user to sync',
      }),
    )
    .optional(),
  firstName: string()
    .describe(
      option({
        description: 'First name of the user to sync',
      }),
    )
    .optional(),
  lastName: string()
    .describe(
      option({
        description: 'Last name of the user to sync',
      }),
    )
    .optional(),
  attributes: array(string().regex(/^\w+:\w+$/u, 'Invalid format. Use attributeKey:attributeValue'))
    .describe(
      option({
        description:
          'Attributes of the user to sync. Will accept the comma-separated key value pairs. Eg: key1:value1,key2:value2',
      }),
    )
    .optional(),
  roles: array(
    union([
      string().regex(/^\w+$/u, 'Invalid format. Use {{role}}'),
      string().regex(/^[-\w]+\/\w+$/u, 'Invalid format. Use {{tenant}}/{{role}}'),
      string().regex(
        /^\w+:\w+#\w+$/u,
        'Invalid format. Use {{resourceInstance}}#{{role}} (accepts either the resource instance id or key using this format resource_type:resource_instance)',
      ),
      string().regex(
        /^[-\w]+\/\w+:\w+#\w+$/u,
        'Invalid format. Use {{tenant}}/{{resourceInstance}}#{{role}}',
      ),
    ]),
  )
    .describe(
      option({
        description:
          'Role assignments to sync for the user. Accepts comma-separated values of the following conventions: `{{role}}` / `{{tenant}}/{{role}}` / `{{tenant}}/{{resourceType}}:{{resourceInstance}}#{{role}}`.',
      }),
    )
    .optional(),
});

interface Props {
  options: zInfer<typeof options>;
}

export default function User({ options: args }: Props) {
  return (
    <AuthProvider scope={'environment'} permit_key={args.apiKey}>
      <APISyncUserComponent options={args} />
    </AuthProvider>
  );
}
