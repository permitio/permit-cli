import React from 'react';
import zod from 'zod';
import { option } from 'pastel';
import { AuthProvider, useAuth } from '#src/components/AuthProvider.js';
import { acceptsSourceKey, isAuditEndpoint, isDefaultSource } from '#src/lib/auditReplay.js';
import TestRunAuditComponent from '#src/components/test/TestRunAuditComponent.js';

export const description = 'Test PDP against audit logs to find differences in behavior';

const endpoint = zod.string().refine(isAuditEndpoint, {
  message: 'Use an HTTPS URL without credentials, query or fragment. Local HTTP is supported.',
});

export const options = zod.object({
  apiKey: zod
    .string()
    .optional()
    .describe(
      option({
        description: 'Source environment key (or set PERMIT_API_KEY)',
      }),
    ),
  apiUrl: endpoint
    .optional()
    .describe(
      option({ description: 'Source API base URL. Alternate sources require an explicit key.' }),
    ),
  pdpUrl: endpoint.default('http://localhost:7766').describe(
    option({
      description: 'Target PDP URL. Set PERMIT_PDP_API_KEY for a separate target credential.',
      alias: 'p',
    }),
  ),
  timeFrame: zod
    .number()
    .min(6)
    .max(72)
    .default(24)
    .describe(
      option({
        description: 'Number of hours of audit logs to replay (6-72)',
        alias: 't',
      }),
    ),
  sourcePdp: zod
    .string()
    .optional()
    .describe(
      option({
        description: 'ID of the PDP to filter audit logs from',
        alias: 's',
      }),
    ),
  users: zod
    .array(zod.string())
    .optional()
    .describe(
      option({
        description: 'Filter logs by user keys or email addresses',
        valueDescription: 'user',
        alias: 'u',
      }),
    ),
  resources: zod
    .array(zod.string())
    .optional()
    .describe(
      option({
        description: 'Filter logs by resource',
        valueDescription: 'resource',
        alias: 'r',
      }),
    ),
  tenant: zod
    .string()
    .optional()
    .describe(
      option({
        description: 'Tenant to filter logs',
      }),
    ),
  action: zod
    .string()
    .optional()
    .describe(
      option({
        description: 'Action to filter logs',
        alias: 'a',
      }),
    ),
  decision: zod
    .enum(['allow', 'deny'])
    .optional()
    .describe(
      option({
        description: 'Decision to filter logs (allow/deny)',
        alias: 'd',
      }),
    ),
  maxLogs: zod
    .number()
    .int()
    .positive()
    .optional()
    .default(1000)
    .describe(
      option({
        description: 'Maximum number of audit logs to process',
        alias: 'm',
      }),
    ),
});

export type AuditOptions = zod.infer<typeof options>;

function SavedAudit({ options: args }: { options: AuditOptions }) {
  const { authToken, scope } = useAuth();
  return <TestRunAuditComponent options={args} sourceKey={authToken} scope={scope} />;
}

export default function Audit({ options: args }: { options: AuditOptions }) {
  const sourceKey = args.apiKey ?? process.env['PERMIT_API_KEY'];
  if (
    !sourceKey &&
    isDefaultSource(args.apiUrl) &&
    (process.env['PERMIT_PDP_API_KEY'] || acceptsSourceKey(args.pdpUrl))
  ) {
    return (
      <AuthProvider scope="environment">
        <SavedAudit options={args} />
      </AuthProvider>
    );
  }
  return <TestRunAuditComponent options={args} sourceKey={sourceKey} />;
}
