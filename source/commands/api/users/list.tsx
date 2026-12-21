import React from 'react';
import { AuthProvider } from '#src/components/AuthProvider.js';
import { boolean, number, object, string } from 'zod';
import type { infer as zInfer } from 'zod';
import { option } from 'pastel';
import PermitUsersListComponent from '#src/components/api/PermitUsersListComponent.js';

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
  expandKey: boolean()
    .optional()
    .default(false)
    .describe(
      option({
        description: 'Show full key values instead of truncated',
        alias: 'e',
      }),
    ),
  page: number()
    .int()
    .positive()
    .optional()
    .default(1)
    .describe(
      option({
        description: 'Page number for pagination',
        alias: 'p',
      }),
    ),
  perPage: number()
    .int()
    .positive()
    .max(100)
    .optional()
    .default(50)
    .describe(
      option({
        description: 'Number of items per page (1-100)',
        alias: 'l',
      }),
    ),
  role: string()
    .optional()
    .describe(
      option({
        description: 'Filter users by role',
        alias: 'r',
      }),
    ),
  tenant: string()
    .optional()
    .describe(
      option({
        description: 'Filter users by tenant',
        alias: 't',
      }),
    ),
  all: boolean()
    .optional()
    .default(false)
    .describe(
      option({
        description: 'Fetch all pages of users starting at page 1',
        alias: 'a',
      }),
    ),
  includeResourceInstanceRoles: boolean()
    .optional()
    .default(false)
    .describe(
      option({
        description: 'Include resource instance roles in the response',
        alias: 'i',
      }),
    ),
});

interface Props {
  options: zInfer<typeof options>;
}

export default function List({ options: args }: Props) {
  return (
    <AuthProvider scope={'environment'} permit_key={args.apiKey}>
      <PermitUsersListComponent options={args} />
    </AuthProvider>
  );
}
