import { isDeepStrictEqual } from 'node:util';
import { migrationClient } from '#src/lib/env/migration/client.js';
import type { Fact, Group } from '#src/lib/env/migration/facts.js';
import { checkSchema, readFacts } from '#src/lib/env/migration/facts.js';

export interface MigrationOptions {
  token: string;
  projectId: string;
  sourceId: string;
  targetId: string;
  conflictStrategy: 'fail' | 'overwrite';
  skipUsers: boolean;
  skipResources: boolean;
  onError?: (message: string) => void;
}

interface Counts {
  success: number;
  failed: number;
  skipped: number;
}

export type MigrationResults = Record<Group, Counts>;

function preflight(source: Map<string, Fact>, target: Map<string, Fact>, overwrite: boolean) {
  const emailOwners = new Map<string, string>();
  for (const [key, fact] of target) {
    if (fact.group === 'users' && fact.body.email) emailOwners.set(fact.body.email, key);
  }
  return Array.from(source, ([key, fact]) => {
    if (fact.group === 'users' && fact.body.email) {
      const owner = emailOwners.get(fact.body.email);
      if (owner && owner !== key) {
        throw new Error(`Cannot migrate ${key}. Another user has this email. Resolve it first.`);
      }
      emailOwners.set(fact.body.email, key);
    }
    for (const dependency of fact.dependencies) {
      const parent = source.get(dependency);
      if (!parent) {
        throw new Error(`Cannot migrate ${key}. Missing source record ${dependency}.`);
      }
      if (
        parent.group === 'resourceInstances' &&
        'tenant' in fact.body &&
        parent.body.tenant !== fact.body.tenant
      ) {
        throw new Error(`Cannot migrate ${key}. Instance ${dependency} belongs to another tenant.`);
      }
    }
    const existing = target.get(key);
    if (!existing) return { key, fact, method: 'POST' } as const;
    if (isDeepStrictEqual(fact.body, existing.body)) {
      return { key, fact, method: 'skip' } as const;
    }
    if (
      fact.group === 'resourceInstances' &&
      existing.group === 'resourceInstances' &&
      fact.body.tenant !== existing.body.tenant
    ) {
      throw new Error(`Cannot migrate ${key}. The target instance belongs to another tenant.`);
    }
    if (!overwrite) {
      throw new Error(
        `Conflict for ${key}. Review the target or choose --conflict-strategy overwrite.`,
      );
    }
    return { key, fact, method: 'PATCH' } as const;
  });
}

/**
 * Copy facts between two resolved environments using portable keys, preserving target-only data.
 *
 * @param options Project credentials, distinct environment IDs and data selection.
 * @returns Counts for each category. Failed writes block only their dependants.
 * @throws If the snapshot, schema or conflict checks fail before the first write.
 */
export async function migrateData(options: MigrationOptions): Promise<MigrationResults> {
  const { token, projectId, sourceId, targetId, skipUsers, skipResources } = options;
  if (!token || !projectId || !sourceId || !targetId || sourceId === targetId) {
    throw new Error('Select two different environments and provide a project API key.');
  }
  if (skipUsers && skipResources) throw new Error('Select users or resources to migrate.');

  const { facts: source } = await readFacts(migrationClient(token, projectId, sourceId), options);
  const destination = migrationClient(token, projectId, targetId);
  const { facts: target, resources } = await readFacts(destination, options);
  const plan = preflight(source, target, options.conflictStrategy === 'overwrite');
  await checkSchema(source, destination, resources);

  const results: MigrationResults = {
    tenants: { success: 0, failed: 0, skipped: 0 },
    users: { success: 0, failed: 0, skipped: 0 },
    memberships: { success: 0, failed: 0, skipped: 0 },
    resourceInstances: { success: 0, failed: 0, skipped: 0 },
    roleAssignments: { success: 0, failed: 0, skipped: 0 },
    relationshipTuples: { success: 0, failed: 0, skipped: 0 },
  };
  const unavailable = new Set<string>();
  for (const { key, fact, method } of plan) {
    const counts = results[fact.group];
    if (fact.dependencies.some(dependency => unavailable.has(dependency))) {
      unavailable.add(key);
      counts.skipped++;
    } else if (method === 'skip') {
      counts.skipped++;
    } else {
      try {
        await destination.write(fact, method);
        counts.success++;
      } catch (error) {
        const reason = error instanceof Error ? error.message : 'Unexpected request failure';
        options.onError?.(`Could not migrate ${key}. ${reason}`);
        unavailable.add(key);
        counts.failed++;
      }
    }
  }
  return results;
}
