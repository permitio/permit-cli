import { cleanKey } from '#src/lib/env/copy/utils.js';
import type { EnvironmentCopy, useEnvironmentApi } from '#src/hooks/useEnvironmentApi.js';
import type { useProjectAPI } from '#src/hooks/useProjectAPI.js';
import type { ApiKeyScope } from '#src/hooks/useApiKeyApi.js';

export interface TransferOptions {
  mode: 'copy' | 'migrate';
  project?: string | undefined;
  from?: string | undefined;
  to?: string | undefined;
  name?: string | undefined;
  description?: string | undefined;
  dataMigration?: boolean | undefined;
  conflictStrategy: EnvironmentCopy['conflict_strategy'];
  skipUsers?: boolean | undefined;
  skipResources?: boolean | undefined;
}

interface Identity {
  id: string;
  key: string;
  name: string;
  organization_id: string;
}

export interface Prompt {
  message: string;
  choices?: { label: string; value: string }[];
  fallback?: string;
}

interface Context {
  scope: ApiKeyScope;
  ask: (prompt: Prompt) => Promise<string>;
  getProjects: ReturnType<typeof useProjectAPI>['getProjects'];
  getEnvironments: ReturnType<typeof useEnvironmentApi>['getEnvironments'];
  copyEnvironment: ReturnType<typeof useEnvironmentApi>['copyEnvironment'];
  progress: (message: string) => void;
}

async function listAll<T extends Identity>(
  kind: string,
  organizationId: string,
  list: (page: { page: number; per_page: number }) => Promise<{
    data?: T[];
    response: Response;
  }>,
) {
  const rows: T[] = [];
  const ids = new Set<string>();
  const perPage = 100;
  for (let page = 1; ; page++) {
    const { response, data } = await list({ page, per_page: perPage }).catch((error: unknown) => {
      throw new Error(`Could not read ${kind} page ${page}. Check connectivity and retry.`, {
        cause: error,
      });
    });
    if (!response.ok || !Array.isArray(data)) {
      throw new Error(`Could not list ${kind} (HTTP ${response.status}). Check access and retry.`);
    }
    for (const item of data) {
      if (
        !item ||
        item.organization_id !== organizationId ||
        ids.has(item.id) ||
        ![item.id, item.name, item.key].every(value => typeof value === 'string' && value.trim())
      ) {
        throw new Error(`Invalid or repeated entry in ${kind}. Check the selected organization.`);
      }
      rows.push(item);
      ids.add(item.id);
    }
    if (data.length < perPage) return rows;
  }
}

function resolve(items: Identity[], value: string, kind: string) {
  const matches = items.filter(item => [item.id, item.key, item.name].includes(value));
  if (matches.length > 1) {
    throw new Error(`Ambiguous ${kind}. Specify a unique ID.`);
  }
  const [result] = matches;
  if (!result) throw new Error(`Unknown ${kind}. Check the ID, key or name.`);
  return result;
}

async function choose(items: Identity[], message: string, ask: Context['ask']) {
  if (items.length === 0) throw new Error(`No choices available. ${message}`);
  const id = await ask({
    message,
    choices: items.map(item => ({ label: `${item.name} (${item.key})`, value: item.id })),
  });
  const item = items.find(entry => entry.id === id);
  if (!item) throw new Error('Invalid selection. Check the available choices and retry.');
  return item;
}

async function selectProject({ scope, getProjects, ask }: Context, project?: string) {
  if (scope.project_id && project === undefined) return scope.project_id;
  const projects = await listAll('projects', scope.organization_id, page =>
    getProjects(undefined, undefined, page),
  );
  const selected =
    project === undefined
      ? await choose(projects, 'Select a project or supply --project.', ask)
      : resolve(projects, project, 'project');
  if (scope.project_id && selected.id !== scope.project_id) {
    throw new Error('Project does not match the API key. Select the authorized project.');
  }
  return selected.id;
}

/**
 * Resolve both environments and optionally copy policies before permitting data writes.
 *
 * @param options CLI inputs for policy copy or standalone migration.
 * @param context Authenticated project, API calls and interactive prompts.
 * @returns Verified environment IDs and the applicable data conflict strategy.
 */
export async function prepareTransfer(options: TransferOptions, context: Context) {
  const { ask, getEnvironments, copyEnvironment, scope, progress } = context;
  const standalone = options.mode === 'migrate';
  if (options.skipResources && options.skipUsers) {
    throw new Error('Choose only one of --skip-resources and --skip-users.');
  }
  if (!standalone && !options.dataMigration && (options.skipResources || options.skipUsers)) {
    throw new Error('Use --data-migration with --skip-users or --skip-resources.');
  }
  const projectId = await selectProject(context, options.project);
  const environments = await listAll('environments', scope.organization_id, page =>
    getEnvironments(projectId, undefined, undefined, page),
  );
  if (environments.some(env => env.project_id !== projectId)) {
    throw new Error('Environment list includes a different project. Check the project and retry.');
  }
  const existing =
    options.to === undefined ? undefined : resolve(environments, options.to, 'target environment');
  const source =
    options.from === undefined
      ? await choose(
          environments.filter(env => env.id !== existing?.id),
          `Select a source environment or supply ${standalone ? '--source' : '--from'}.`,
          ask,
        )
      : resolve(environments, options.from, 'source environment');
  if (source.id === existing?.id) {
    throw new Error('Source and target must be different environments.');
  }
  const sourceId = source.id;
  if (standalone) {
    const target =
      existing ??
      (await choose(
        environments.filter(env => env.id !== sourceId),
        'Select a target environment or supply --target.',
        ask,
      ));
    return { projectId, sourceId, targetId: target.id, conflictStrategy: options.conflictStrategy };
  }

  let target: EnvironmentCopy['target_env'];
  if (existing) {
    target = { existing: existing.id };
  } else {
    const name = (
      options.name ?? (await ask({ message: 'Input the new environment name (--name).' }))
    ).trim();
    const key = cleanKey(name);
    if (!key) throw new Error('Provide a name that produces a nonempty environment key.');
    if (environments.some(env => env.key === key)) {
      throw new Error('An environment with this key exists. Choose a new name or specify --to.');
    }
    const description =
      options.description ??
      (await ask({
        message: 'Input the new environment description (--description). Press Enter to skip.',
        fallback: '',
      }));
    target = { new: { key, name, description } };
  }

  const conflictStrategy = existing ? options.conflictStrategy : 'fail';
  progress('Copying environment policies…');
  const all = { include: [], exclude: [] };
  const { response, data } = await copyEnvironment(projectId, sourceId, {
    target_env: target,
    conflict_strategy: conflictStrategy,
    scope: { resources: all, roles: all, user_sets: all, resource_sets: all, custom_policies: all },
  }).catch((error: unknown) => {
    throw new Error('Could not verify the copy response. Inspect the target before retrying.', {
      cause: error,
    });
  });
  if (response.status !== 201) {
    throw new Error(
      `Environment copy failed (HTTP ${response.status}). Check access and conflicts.`,
    );
  }
  if (
    !data ||
    typeof data.id !== 'string' ||
    !data.id.trim() ||
    data.project_id !== projectId ||
    data.organization_id !== scope.organization_id ||
    data.id === sourceId ||
    data.key !== (existing?.key ?? target.new?.key) ||
    (existing ? existing.id !== data.id : environments.some(env => env.id === data.id))
  ) {
    throw new Error('Could not verify the copied environment. Inspect the target before retrying.');
  }
  return { projectId, sourceId, targetId: data.id, conflictStrategy };
}
