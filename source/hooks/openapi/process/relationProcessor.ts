import { HTTP_METHODS, sanitizeKey } from '#src/utils/openapiUtils.js';
import type { PathItem, RelationData } from '#src/utils/openapiUtils.js';
import type { usePermitResourceApi } from '#src/hooks/openapi/usePermitResourceApi.js';
import type { usePermitRelationApi } from '#src/hooks/openapi/usePermitRelationApi.js';

type RelationApi = ReturnType<typeof usePermitRelationApi>;

/** Create both endpoints before deriving roles from a path or operation relation. */
export async function processRelations(
  resources: Set<string>,
  paths: Record<string, PathItem>,
  createResource: ReturnType<typeof usePermitResourceApi>['createResource'],
  createRelation: RelationApi['createRelation'],
  setProgress: (message: string) => void,
) {
  const created = new Set<string>();
  async function apply(relation: RelationData) {
    const { subject_resource: subject, object_resource: object } = relation;
    const key = relation.key || 'parent';
    const name = relation.name || 'parent';
    const identity = [sanitizeKey(subject), key, sanitizeKey(object)].join(':');
    if (created.has(identity)) return;
    for (const endpoint of [subject, object]) {
      const resource = sanitizeKey(endpoint);
      if (!resource) throw new Error(`Missing resource for relation ${key}`);
      if (resources.has(resource)) continue;
      const { error, response } = await createResource(resource, endpoint);
      if (error || !response.ok) {
        throw new Error(`Failed to create resource ${resource}: ${error || response.status}`);
      }
      resources.add(resource);
    }
    setProgress(`Creating relation between ${subject} and ${object}...`);
    const result = await createRelation({
      subject_resource: sanitizeKey(object),
      object_resource: sanitizeKey(subject),
      key,
      name,
      description: `${subject} ${name} ${object}`,
    });
    if (!result.success) {
      throw new Error(`Failed to create relation ${key}: ${result.error || result.status}`);
    }
    created.add(identity);
  }

  for (const path of Object.values(paths)) {
    if (!path?.['x-permit-resource']) continue;
    if (path['x-permit-relation']) await apply(path['x-permit-relation']);
    for (const method of HTTP_METHODS) {
      const relation = path[method]?.['x-permit-relation'];
      if (relation) await apply(relation);
    }
  }
}

export async function processDerivedRoles(
  paths: Record<string, PathItem>,
  createDerivedRole: RelationApi['createDerivedRole'],
) {
  for (const path of Object.values(paths)) {
    for (const method of HTTP_METHODS) {
      const role = path?.[method]?.['x-permit-derived-role'];
      if (!role || typeof role !== 'object') continue;
      const resource = sanitizeKey(role.resource || path['x-permit-resource'] || '');
      const result = await createDerivedRole({
        base_role: role.base_role,
        derived_role: role.derived_role,
        resource,
        relation: role.relation || 'parent',
      });
      if (!result.success) {
        const reason =
          typeof result.error === 'string' ? result.error : JSON.stringify(result.error);
        throw new Error(`Failed to derive role ${resource}:${role.derived_role}: ${reason}`);
      }
    }
  }
}
