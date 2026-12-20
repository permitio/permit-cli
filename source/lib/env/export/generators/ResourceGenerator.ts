import type { components } from '#src/lib/api/v1.js';
import type { ExportClient } from '#src/lib/env/export/client.js';
import type { HCLGenerator, WarningCollector } from '#src/lib/env/export/types.js';
import { createSafeId, hclTemplate } from '#src/lib/env/export/utils.js';

type Resource = components['schemas']['ResourceRead'];

interface ResourceData {
  label: string;
  key: string;
  name: string;
  description: string;
  urn?: string;
  actions: Record<string, components['schemas']['ActionBlockRead']>;
  attributes: Record<string, components['schemas']['AttributeBlockRead']>;
}

export class ResourceGenerator implements HCLGenerator {
  name = 'resources';
  readonly exportedResources = new Map<string, Resource>();
  private readonly template = hclTemplate<{ resources: ResourceData[] }>('resource.hcl');

  constructor(
    private permit: ExportClient,
    private warningCollector: WarningCollector,
  ) {}

  async generateHCL(): Promise<string> {
    this.exportedResources.clear();
    try {
      const all = await this.permit.api.resources.list();
      const resources = all.filter(resource => resource.key !== '__user');
      if (resources.length === 0) return '';

      const rendered = this.template({
        resources: resources.map(resource => ({
          label: createSafeId(resource.key),
          key: resource.key,
          name: resource.name,
          description: resource.description ?? '',
          ...(resource.urn && { urn: resource.urn }),
          actions: Object.fromEntries(
            Object.entries(resource.actions ?? {}).map(([key, action]) => [
              key,
              { ...action, name: action.name || key.charAt(0).toUpperCase() + key.slice(1) },
            ]),
          ),
          attributes: resource.attributes ?? {},
        })),
      });
      for (const resource of resources) this.exportedResources.set(resource.key, resource);
      return `\n# Resources\n${rendered}`;
    } catch (error) {
      this.warningCollector.addWarning(`Failed to export resources: ${error}`);
      return '';
    }
  }
}
