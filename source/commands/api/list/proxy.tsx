import React from 'react';
import { AuthProvider } from '#src/components/AuthProvider.js';
import { boolean, number, object, string } from 'zod';
import type { infer as zInfer } from 'zod';
import { option } from 'pastel';
import APIListProxyComponent from '#src/components/api/proxy/APIListProxyComponent.js';

export const options = object({
  apiKey: string()
    .optional()
    .describe(
      option({
        description: 'Your Permit.io API key',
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
    .optional()
    .default(1)
    .describe(
      option({
        description: 'Page number for pagination',
        alias: 'p',
      }),
    ),
  perPage: number()
    .optional()
    .default(30)
    .describe(
      option({
        description: 'Number of items per page',
        alias: 'l',
      }),
    ),
  all: boolean()
    .optional()
    .default(false)
    .describe(
      option({
        description: 'Fetch all pages of users',
        alias: 'a',
      }),
    ),
});

interface Props {
  options: zInfer<typeof options>;
}

export default function Proxy({ options: args }: Props) {
  return (
    <AuthProvider scope={'environment'} permit_key={args.apiKey}>
      <APIListProxyComponent options={{ ...args }} />
    </AuthProvider>
  );
}
