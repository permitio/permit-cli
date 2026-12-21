import { randomUUID } from 'node:crypto';
import { useEffect, useState } from 'react';
import { useTenantApi } from '#src/hooks/useTenantApi.js';
import { useUserApi } from '#src/hooks/useUserApi.js';
import { useAuth } from '#src/components/AuthProvider.js';
import { createExportClient } from '#src/lib/env/export/client.js';
import { buildSnapshot } from '#src/lib/test/policySnapshot.js';
import { saveFile } from '#src/utils/fileSaver.js';

type Snapshot = Awaited<ReturnType<typeof buildSnapshot>>;
interface Options {
  dryRun: boolean;
  models: string[];
  path?: string | undefined;
  isTestTenant?: boolean;
}

export function useGeneratePolicySnapshot({ dryRun, models, path, isTestTenant = true }: Options) {
  const { authToken, scope } = useAuth();
  const { createTenant } = useTenantApi();
  const { createUser } = useUserApi();
  const [snapshot, setSnapshot] = useState<Snapshot>();
  const [error, setError] = useState<string>();
  const [selection] = useState(() => [...new Set(models)]);
  useEffect(() => {
    let active = true;
    async function generate() {
      const { api } = createExportClient(authToken, scope);
      const tenantId = isTestTenant ? `test-tenant-${randomUUID()}` : 'default';
      const plan = await buildSnapshot(api, selection, tenantId);
      if (!active) return;
      if (!dryRun) {
        if (isTestTenant) {
          const result = await createTenant({
            key: tenantId,
            name: tenantId,
            attributes: {},
            description: 'Test tenant created by Permit CLI',
          });
          if (!result.response.ok) {
            throw new Error(
              `Could not create tenant ${tenantId} (HTTP ${result.response.status}).`,
            );
          }
        }
        for (const user of plan.users) {
          if (!active) return;
          const result = await createUser({
            key: user.key,
            email: user.email,
            first_name: user.firstName,
            last_name: user.lastName,
            attributes: {},
            role_assignments: user.roles.map(role => ({ role, tenant: tenantId })),
          });
          if (!result.response.ok) {
            throw new Error(
              `Could not create user ${user.key} in ${tenantId} (HTTP ${result.response.status}).`,
            );
          }
        }
      }
      if (path && active) {
        const data = dryRun ? { users: plan.users, config: plan.config } : { config: plan.config };
        const saved = await saveFile(path, JSON.stringify(data, null, 2));
        if (saved.error) throw new Error(`Could not save ${path}: ${saved.error}`);
      }
      if (active) setSnapshot(plan);
    }
    void generate().catch((error_: unknown) => {
      if (active) setError(error_ instanceof Error ? error_.message : String(error_));
    });
    return () => {
      active = false;
    };
  }, [authToken, scope, createTenant, createUser, dryRun, isTestTenant, path, selection]);
  return {
    state: snapshot ? 'done' : 'loading',
    error,
    createdUsers: snapshot?.users ?? [],
    tenantId: snapshot?.tenantId,
    finalConfig: snapshot?.config ?? [],
  };
}
