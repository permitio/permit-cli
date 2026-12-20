import type { ExportClient } from '#src/lib/env/export/client.js';
import type { HCLGenerator, WarningCollector } from '#src/lib/env/export/types.js';
import type { ExportedSet } from '#src/lib/env/export/utils.js';
import { conditionSets, createSafeId, hclTemplate } from '#src/lib/env/export/utils.js';

type UserSetData = ExportedSet & { dependencies: string[] };

export class UserSetGenerator implements HCLGenerator {
  name = 'user set';
  readonly exportedKeys = new Set<string>();
  private readonly template = hclTemplate<{ sets: UserSetData[] }>('user-set.hcl');
  private attributes: ReadonlySet<string> = new Set();

  constructor(
    private permit: ExportClient,
    private warningCollector: WarningCollector,
  ) {}

  /** Limit dependencies to the attributes declared by this export. */
  setUserAttributes(keys: ReadonlySet<string>): void {
    this.attributes = keys;
  }

  private dependencies(conditions: object): string[] {
    const json = JSON.stringify(conditions);
    const dependencies = [];
    for (const key of this.attributes) {
      if (
        json.includes(JSON.stringify(`user.${key}`)) ||
        json.includes(JSON.stringify(`subject.${key}`))
      ) {
        dependencies.push(`permitio_user_attribute.${createSafeId(`user_${key}`)}`);
      }
    }
    return dependencies;
  }

  async generateHCL(): Promise<string> {
    this.exportedKeys.clear();
    try {
      const all = await this.permit.api.conditionSets.list();
      const sets = conditionSets(all, 'userset', this.warningCollector).map(set => ({
        ...set,
        dependencies: this.dependencies(set.conditions),
      }));
      if (sets.length === 0) return '';
      const rendered = this.template({ sets });
      for (const set of sets) this.exportedKeys.add(set.key);
      return `\n# User Sets\n${rendered}`;
    } catch (error) {
      this.warningCollector.addWarning(`Failed to export user sets: ${error}`);
      return '';
    }
  }
}
