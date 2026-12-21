import type { ExportClient } from '#src/lib/env/export/client.js';
import type { HCLGenerator, WarningCollector } from '#src/lib/env/export/types.js';
import type { ExportedSet } from '#src/lib/env/export/utils.js';
import { conditionSets, createSafeId, hclTemplate } from '#src/lib/env/export/utils.js';

type ResourceSetData = ExportedSet & { resource: string };

export class ResourceSetGenerator implements HCLGenerator {
  name = 'resource sets';
  readonly resourceLabels = new Map<string, string>();
  private readonly template = hclTemplate<{ sets: ResourceSetData[] }>('resource-set.hcl');

  constructor(
    private permit: ExportClient,
    private warningCollector: WarningCollector,
  ) {}

  async generateHCL(): Promise<string> {
    this.resourceLabels.clear();
    try {
      const all = await this.permit.api.conditionSets.list();
      const candidates = conditionSets(all, 'resourceset', this.warningCollector);
      if (candidates.length === 0) return '';

      const resources = await this.permit.api.resources.list();
      const labels = new Map<string, string>();
      for (const resource of resources) {
        if (resource.key !== '__user') {
          const label = createSafeId(resource.key);
          labels.set(resource.key, label);
          labels.set(resource.id, label);
        }
      }
      const sets: ResourceSetData[] = [];
      for (const set of candidates) {
        const resource = set.resourceId && labels.get(set.resourceId);
        if (resource) {
          sets.push({ ...set, resource });
        } else {
          this.warningCollector.addWarning(`Cannot resolve the resource of set "${set.key}".`);
        }
      }
      if (sets.length === 0) return '';
      const rendered = this.template({ sets });
      for (const set of sets) this.resourceLabels.set(set.key, set.resource);
      return `\n# Resource Sets\n${rendered}`;
    } catch (error) {
      this.warningCollector.addWarning(`Failed to export resource sets: ${error}`);
      return '';
    }
  }
}
