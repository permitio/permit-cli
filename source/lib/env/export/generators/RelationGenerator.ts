import he from 'he';
import type { ExportClient } from '#src/lib/env/export/client.js';
import type { HCLGenerator, WarningCollector } from '#src/lib/env/export/types.js';
import { createSafeId, hclTemplate } from '#src/lib/env/export/utils.js';

interface RelationData {
  label: string;
  name: string;
  key: string;
  description: string;
  subject: string;
  object: string;
}

export class RelationGenerator implements HCLGenerator {
  name = 'relation';
  private readonly template = hclTemplate<{ relations: RelationData[] }>('relation.hcl');
  private readonly relationIdMap = new Map<string, string>();

  constructor(
    private permit: ExportClient,
    private warningCollector: WarningCollector,
  ) {}

  /** Look up the exact declaration for each subject, relation and object. */
  getRelationIdMap(): Map<string, string> {
    return this.relationIdMap;
  }

  async generateHCL(): Promise<string> {
    this.relationIdMap.clear();
    try {
      const all = await this.permit.api.resources.list();
      const resources = all.filter(resource => resource.key && resource.key !== '__user');
      const keys = new Map(resources.map(resource => [resource.id, resource.key]));
      const exported = new Set(resources.map(resource => resource.key));
      const relations: RelationData[] = [];
      for (const resource of resources) {
        const resourceKey = resource.key;
        try {
          const rows = await this.permit.api.resourceRelations.list({ resourceKey });
          for (const row of rows) {
            const subject = keys.get(row.subject_resource) ?? row.subject_resource;
            const object = keys.get(row.object_resource) ?? row.object_resource;
            if (!row.key || !exported.has(subject) || !exported.has(object)) {
              this.warningCollector.addWarning(
                `Invalid or unresolved relation "${row.key}" on "${resourceKey}".`,
              );
              continue;
            }
            const lookup = `${subject}:${row.key}:${object}`;
            if (this.relationIdMap.has(lookup)) continue;
            const label = createSafeId(subject, row.key, object);
            this.relationIdMap.set(lookup, label);
            relations.push({
              label,
              name: row.name ? he.decode(row.name) : row.key,
              key: row.key,
              description: he.decode(row.description ?? ''),
              subject: createSafeId(subject),
              object: createSafeId(object),
            });
          }
        } catch (error) {
          this.warningCollector.addWarning(
            `Failed to get relations for resource '${resourceKey}': ${error}`,
          );
        }
      }
      return relations.length > 0 ? `\n# Relations\n${this.template({ relations })}` : '';
    } catch (error) {
      this.relationIdMap.clear();
      this.warningCollector.addWarning(`Failed to export relations: ${error}`);
      return '';
    }
  }
}
