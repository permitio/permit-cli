import type { components } from '#src/lib/api/v1.js';
import type { ExportClient } from '#src/lib/env/export/client.js';
import type { HCLGenerator } from '#src/lib/env/export/types.js';
import { createSafeId, hclTemplate } from '#src/lib/env/export/utils.js';

interface ActionGroup {
  label: string;
  resource: string;
  group: components['schemas']['ResourceActionGroupRead'];
}

/** Declare each action group before exporting the roles that grant it. */
export class ActionGroupGenerator implements HCLGenerator {
  name = 'action groups';
  readonly dependencies = new Map<string, string>();
  private readonly template = hclTemplate<{ groups: ActionGroup[] }>('action-group.hcl');

  constructor(
    private permit: ExportClient,
    private resources: ReadonlyMap<string, components['schemas']['ResourceRead']>,
  ) {}

  async generateHCL(): Promise<string> {
    this.dependencies.clear();
    const groups: ActionGroup[] = [];
    for (const [resourceKey, resource] of this.resources) {
      const expected = new Set(Object.keys(resource.action_groups ?? {}));

      // The resource embeds only action keys. Group metadata lives on its own endpoint.
      const definitions =
        expected.size === 0 ? [] : await this.permit.api.actionGroups.list({ resourceKey });
      for (const group of definitions) {
        const key = `${resourceKey}:${group.key}`;
        if (!expected.delete(group.key)) {
          throw new Error(`Unexpected or duplicate action group "${key}". Retry the export.`);
        }
        for (const action of group.actions) {
          if (!Object.hasOwn(resource.actions, action)) {
            throw new Error(`Missing action "${action}" for action group "${key}".`);
          }
        }
        const snapshot = new Set(resource.action_groups[group.key]);
        if (
          group.actions.length !== snapshot.size ||
          group.actions.some(a => !snapshot.delete(a))
        ) {
          throw new Error(`Action group "${key}" changed during export. Retry the export.`);
        }
        const label = createSafeId(resourceKey, group.key);
        this.dependencies.set(key, `permitio_resource_action_group.${label}`);
        groups.push({ label, resource: createSafeId(resourceKey), group });
      }
      if (expected.size > 0) {
        throw new Error(`Missing action groups on "${resourceKey}": ${[...expected].join(', ')}.`);
      }
    }
    return groups.length === 0 ? '' : `\n# Action Groups\n${this.template({ groups })}`;
  }
}
