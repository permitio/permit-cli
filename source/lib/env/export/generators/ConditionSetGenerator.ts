import type { ExportClient } from '#src/lib/env/export/client.js';
import type { HCLGenerator } from '#src/lib/env/export/types.js';
import { createSafeId, hclTemplate } from '#src/lib/env/export/utils.js';

interface RuleReferences {
  userSets: ReadonlySet<string>;
  resourceSetLabels: ReadonlyMap<string, string>;
  resources: ReadonlyMap<string, { actions: Record<string, unknown> }>;
  roleIds: ReadonlyMap<string, string>;
  globalPermissions: ReadonlyMap<string, readonly string[]>;
}

interface Rule {
  label: string;
  user: string;
  resource: string;
  permission: string;
  isRole: boolean;
  isResource: boolean;
}

// The list endpoint names system-generated sets by prefixing the role or resource key.
const generatedPrefix = '__autogen_';

/** Resolve set grants against declarations that made it into this export. */
export class ConditionSetGenerator implements HCLGenerator {
  name = 'condition set rules';
  private readonly template = hclTemplate<{ rules: Rule[] }>('condition-set.hcl');

  constructor(
    private permit: ExportClient,
    private references: RuleReferences,
  ) {}

  async generateHCL(): Promise<string> {
    const { userSets, resourceSetLabels, resources, roleIds, globalPermissions } = this.references;
    const rules = new Map<string, Rule>();
    for (const grant of await this.permit.api.conditionSetRules.list()) {
      const { user_set: user, resource_set: resource, permission } = grant;
      const isRole = user.startsWith(generatedPrefix);
      const isResource = resource.startsWith(generatedPrefix);
      const role = isRole ? user.slice(generatedPrefix.length) : user;
      const roleId = roleIds.get(role);
      const resourceKey = isResource ? resource.slice(generatedPrefix.length) : resource;

      if (isRole ? !roleId || !globalPermissions.has(role) : !userSets.has(user)) {
        throw new Error(`Unresolved user set or role "${user}" for "${permission}".`);
      }
      if (isResource ? !resources.has(resourceKey) : !resourceSetLabels.has(resourceKey)) {
        throw new Error(`Unresolved resource set or resource "${resource}" for "${permission}".`);
      }

      const [owner, action, extra] = permission.split(':');
      const targetLabel = isResource
        ? createSafeId(resourceKey)
        : resourceSetLabels.get(resourceKey);
      const definition = owner && resources.get(owner);
      if (
        !definition ||
        !action ||
        extra !== undefined ||
        createSafeId(owner) !== targetLabel ||
        !Object.hasOwn(definition.actions, action)
      ) {
        throw new Error(`Unresolved permission "${permission}" for resource set "${resource}".`);
      }

      // A direct RBAC grant may also appear as a rule between two generated sets.
      const alreadyGranted =
        isRole && isResource && globalPermissions.get(role)?.includes(permission);
      if (!alreadyGranted) {
        const identity = createSafeId(user, resource, permission);
        const label = grant.key ? createSafeId(grant.key) : identity;
        const target = isResource ? 'permitio_resource' : 'permitio_resource_set';
        rules.set(identity, {
          label,
          user: isRole ? `permitio_role.${roleId}` : `permitio_user_set.${createSafeId(user)}`,
          resource: `${target}.${createSafeId(resourceKey)}`,
          permission,
          isRole,
          isResource,
        });
      }
    }
    if (rules.size === 0) return '';
    const labels = new Set([...rules.values()].map(rule => rule.label));
    if (labels.size !== rules.size) {
      throw new Error('Different grants share a condition set rule key. Check the set rules.');
    }
    return `\n# Condition Set Rules\n${this.template({ rules: [...rules.values()] })}`;
  }
}
