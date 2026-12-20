import React from 'react';
import { AuthProvider } from '#src/components/AuthProvider.js';
import { object, string } from 'zod';
import type { infer as zInfer } from 'zod';
import { option } from 'pastel';
import PermitUsersAssignComponent from '#src/components/api/PermitUsersAssignComponent.js';

export const options = object({
  apiKey: string()
    .optional()
    .describe(
      option({
        description: 'Your Permit.io API key',
      }),
    ),
  projectId: string()
    .optional()
    .describe(
      option({
        description: 'Permit.io Project ID',
      }),
    ),
  envId: string()
    .optional()
    .describe(
      option({
        description: 'Permit.io Environment ID',
      }),
    ),
  user: string().describe(
    option({
      description: 'User ID to assign role to',
    }),
  ),
  role: string().describe(
    option({
      description: 'Role key to assign',
    }),
  ),
  tenant: string().describe(
    option({
      description: 'Tenant key for the role assignment',
    }),
  ),
});

interface Props {
  options: zInfer<typeof options>;
}

export default function Assign({ options: args }: Props) {
  return (
    <AuthProvider scope={'environment'} permit_key={args.apiKey}>
      <PermitUsersAssignComponent options={{ ...args }} />
    </AuthProvider>
  );
}
