import type { components } from '#src/lib/api/v1.js';
import type { ExportClient } from '#src/lib/env/export/client.js';
import type { HCLGenerator, WarningCollector } from '#src/lib/env/export/types.js';
import { createSafeId, hclTemplate } from '#src/lib/env/export/utils.js';

interface Derivation {
  label: string;
  role: string;
  onResource: string;
  toRole: string;
  resource: string;
  linkedBy: string;
}

export class RoleDerivationGenerator implements HCLGenerator {
  name = 'role derivation';
  private readonly template = hclTemplate<{ derivations: Derivation[] }>('role-derivation.hcl');
  private relationIdMap: ReadonlyMap<string, string> = new Map();
  private roleIdMap: ReadonlyMap<string, string> = new Map();

  constructor(
    private permit: ExportClient,
    private warningCollector: WarningCollector,
  ) {}

  setRelationIdMap(relationIdMap: ReadonlyMap<string, string>): void {
    this.relationIdMap = relationIdMap;
  }

  setRoleIdMap(roleIdMap: ReadonlyMap<string, string>): void {
    this.roleIdMap = roleIdMap;
  }

  private resolve(
    grant: components['schemas']['DerivedRoleRuleRead'],
    resourceKey: string,
    targetRole: string,
  ): Derivation | undefined {
    const { on_resource: source, linked_by_relation: relation, role: sourceRole } = grant;
    const from = `${source}:${sourceRole}`;
    const to = `${resourceKey}:${targetRole}`;
    const role = this.roleIdMap.get(from);
    const toRole = this.roleIdMap.get(to);
    if (!role || !toRole) {
      this.warningCollector.addWarning(`Role ID not found for ${role ? to : from}.`);
      return;
    }
    const linkedBy = this.relationIdMap.get(`${source}:${relation}:${resourceKey}`);
    if (!linkedBy) {
      this.warningCollector.addWarning(`Unresolved relation "${relation}" from ${from} to ${to}.`);
      return;
    }
    return {
      label: createSafeId(source, sourceRole, relation, resourceKey, targetRole),
      role,
      onResource: createSafeId(source),
      toRole,
      resource: createSafeId(resourceKey),
      linkedBy,
    };
  }

  async generateHCL(): Promise<string> {
    const derivations = new Map<string, Derivation>();
    try {
      const resources = await this.permit.api.resources.list();
      for (const { key: resourceKey } of resources.filter(row => row.key && row.key !== '__user')) {
        try {
          const roles = await this.permit.api.resourceRoles.list({ resourceKey });
          for (const role of roles) {
            for (const grant of role.granted_to?.users_with_role ?? []) {
              const row = this.resolve(grant, resourceKey, role.key);
              if (row) derivations.set(row.label, row);
            }
          }
        } catch (error) {
          this.warningCollector.addWarning(
            `Failed to process roles for resource '${resourceKey}': ${error}`,
          );
        }
      }
    } catch (error) {
      this.warningCollector.addWarning(`Failed to fetch resources: ${error}`);
    }
    if (derivations.size === 0) return '';
    return `\n# Role Derivations\n${this.template({ derivations: [...derivations.values()] })}`;
  }
}
