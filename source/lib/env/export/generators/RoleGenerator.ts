import type { components } from '#src/lib/api/v1.js';
import type { ExportClient } from '#src/lib/env/export/client.js';
import type { HCLGenerator, WarningCollector } from '#src/lib/env/export/types.js';
import { createSafeId, hclTemplate } from '#src/lib/env/export/utils.js';

type Role = components['schemas']['RoleRead'] | components['schemas']['ResourceRoleRead'];
interface RoleData {
  key: string;
  name: string;
  label: string;
  resource?: string;
  definition: Role;
  dependencies: string[];
}

export class RoleGenerator implements HCLGenerator {
  name = 'roles';
  readonly globalPermissions = new Map<string, readonly string[]>();
  private readonly template = hclTemplate<{ roles: RoleData[] }>('role.hcl');
  private readonly roleIdMap = new Map<string, string>();
  private groups: ReadonlyMap<string, string> = new Map();

  constructor(
    private permit: ExportClient,
    private warningCollector: WarningCollector,
  ) {}

  /** Map global keys and resource:role keys to their exported Terraform labels. */
  getRoleIdMap(): Map<string, string> {
    return this.roleIdMap;
  }

  /** Resolve resource:group permissions to action group declarations in this export. */
  setActionGroupDependencies(groups: ReadonlyMap<string, string>): void {
    this.groups = groups;
  }

  private dependencies(
    role: Role,
    resources: ReadonlyMap<string, components['schemas']['ResourceRead']>,
    resource?: string,
  ): string[] {
    const dependencies = new Set<string>();
    if (resource) dependencies.add(`permitio_resource.${createSafeId(resource)}`);
    for (const permission of role.permissions ?? []) {
      const qualified =
        resource && !permission.includes(':') ? `${resource}:${permission}` : permission;
      const [target, action, extra] = qualified.split(':');
      const definition = target && resources.get(target);
      const group = this.groups.get(qualified);
      if (
        !definition ||
        !action ||
        extra !== undefined ||
        (resource && resource !== target) ||
        (!group && !Object.hasOwn(definition.actions ?? {}, action))
      ) {
        this.warningCollector.addWarning(
          `Unresolved permission "${qualified}" for role "${role.key}".`,
        );
        continue;
      }
      dependencies.add(`permitio_resource.${createSafeId(definition.key)}`);
      if (group) dependencies.add(group);
    }
    for (const parent of role.extends ?? []) {
      const key = resource ? `${resource}:${parent}` : parent;
      const label = this.roleIdMap.get(key);
      if (label) {
        dependencies.add(`permitio_role.${label}`);
      } else {
        this.warningCollector.addWarning(
          `Cannot resolve inherited role "${key}" for "${role.key}".`,
        );
      }
    }
    return [...dependencies];
  }

  async generateHCL(): Promise<string> {
    this.roleIdMap.clear();
    this.globalPermissions.clear();
    try {
      const [globals, all] = await Promise.all([
        this.permit.api.roles.list(),
        this.permit.api.resources.list(),
      ]);
      const resources = all.filter(resource => resource.key !== '__user');
      const byKey = new Map(resources.map(resource => [resource.key, resource]));
      const scoped = resources.flatMap(resource =>
        Object.entries(resource.roles ?? {}).map(([key, role]) => ({
          resource: resource.key,
          key,
          role,
        })),
      );

      // Build the complete lookup before resolving parents, including forward references.
      const unique = new Set(globals.map(role => role.key));
      const duplicates = new Set<string>();
      for (const { key } of scoped) {
        if (unique.has(key)) duplicates.add(key);
        unique.add(key);
      }
      for (const { resource, key } of scoped) {
        const label = duplicates.has(key) ? createSafeId(resource, key) : createSafeId(key);
        this.roleIdMap.set(`${resource}:${key}`, label);
      }
      for (const role of globals) {
        this.roleIdMap.set(role.key, createSafeId(role.key));
        this.globalPermissions.set(role.key, role.permissions ?? []);
      }
      const roles: RoleData[] = [];
      for (const { resource, key, role } of scoped) {
        roles.push({
          key,
          name: role.name || key,
          definition: role,
          label: this.roleIdMap.get(`${resource}:${key}`)!,
          resource: createSafeId(resource),
          dependencies: this.dependencies(role, byKey, resource),
        });
      }
      for (const role of globals) {
        roles.push({
          key: role.key,
          name: role.name || role.key,
          definition: role,
          label: this.roleIdMap.get(role.key)!,
          dependencies: this.dependencies(role, byKey),
        });
      }
      return roles.length > 0 ? `\n# Roles\n${this.template({ roles })}` : '';
    } catch (error) {
      this.roleIdMap.clear();
      this.globalPermissions.clear();
      this.warningCollector.addWarning(`Failed to fetch data from Permit API: ${error}`);
      return '';
    }
  }
}
