import React from 'react';
import { AuthProvider } from '#src/components/AuthProvider.js';
import { object, string } from 'zod';
import type { infer as zInfer } from 'zod';
import { option } from 'pastel';
import PermitUsersUnassignComponent from '#src/components/api/PermitUsersUnassignComponent.js';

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
      description: 'User ID to unassign role from',
    }),
  ),
  role: string().describe(
    option({
      description: 'Role key to unassign',
    }),
  ),
  tenant: string().describe(
    option({
      description: 'Tenant key for the role unassignment',
    }),
  ),
});

interface Props {
  options: zInfer<typeof options>;
}

export default function Unassign({ options: args }: Props) {
  return (
    <AuthProvider scope={'environment'} permit_key={args.apiKey}>
      <PermitUsersUnassignComponent options={{ ...args }} />
    </AuthProvider>
  );
}
