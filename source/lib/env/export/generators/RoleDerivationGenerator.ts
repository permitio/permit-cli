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

interface Conditions {
  role: string;
  resource: string;
  dependencies: string[];
}

export class RoleDerivationGenerator implements HCLGenerator {
  name = 'role derivation';
  private readonly template = hclTemplate<{ derivations: Derivation[]; conditions: Conditions[] }>(
    'role-derivation.hcl',
  );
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
    target: components['schemas']['ResourceRoleRead'],
  ): Derivation | undefined {
    const { on_resource: source, linked_by_relation: relation, role: sourceRole } = grant;
    const from = `${source}:${sourceRole}`;
    const to = `${resourceKey}:${target.key}`;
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
    // The provider sets this once per derived role, which covers all its rules.
    if (
      grant.when?.no_direct_roles_on_object &&
      !target.granted_to?.when?.no_direct_roles_on_object
    ) {
      this.warningCollector.addWarning(
        `Cannot export no_direct_roles_on_object of the rule from ${from} to ${to} ` +
          `by relation "${relation}". Terraform can only set it for the whole role.`,
      );
      return;
    }
    return {
      label: createSafeId(source, sourceRole, relation, resourceKey, target.key),
      role,
      onResource: createSafeId(source),
      toRole,
      resource: createSafeId(resourceKey),
      linkedBy,
    };
  }

  async generateHCL(): Promise<string> {
    const derivations = new Map<string, Derivation>();
    const conditions: Conditions[] = [];
    try {
      const resources = await this.permit.api.resources.list();
      for (const { key: resourceKey } of resources.filter(row => row.key && row.key !== '__user')) {
        try {
          const roles = await this.permit.api.resourceRoles.list({ resourceKey });
          for (const role of roles) {
            const rows = (role.granted_to?.users_with_role ?? []).flatMap(
              grant => this.resolve(grant, resourceKey, role) ?? [],
            );
            for (const row of rows) derivations.set(row.label, row);
            const [first] = rows;
            if (first && role.granted_to?.when?.no_direct_roles_on_object) {
              conditions.push({
                role: first.toRole,
                resource: first.resource,
                dependencies: [...new Set(rows.map(row => row.label))],
              });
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
    return `\n# Role Derivations\n${this.template({ derivations: [...derivations.values()], conditions })}`;
  }
}
