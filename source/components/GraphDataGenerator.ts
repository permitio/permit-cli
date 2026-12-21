interface ResourceInstance {
  label: string;
  value: string;
  id: string;
  id2: string;
}

interface Relationship {
  label: string;
  objectId: string;
  subjectId: string;
}

interface RoleAssignment {
  user: string;
  email: string;
  role: string;
  resourceInstance: string;
}

const ResourceInstanceClass = 'resource-instance-node';

/** Use resolved instance IDs for both endpoints, even across result pages. */
export const generateGraphData = (
  resources: ResourceInstance[],
  relationships: Map<string, Relationship[]>,
  roleAssignments: RoleAssignment[],
) => {
  const nodes: { data: { id: string; label: string }; classes?: string }[] = resources.map(
    resource => ({
      data: { id: resource.id, label: ` ${resource.label}`, id2: resource.id2 },
      classes: ResourceInstanceClass,
    }),
  );

  const edges = new Map<
    string,
    {
      data: { source: string; target: string; label: string };
      classes: string;
    }
  >();
  const existingNodeIds = new Set(nodes.map(node => node.data.id));

  function ensureNode(id: string, label: string, classes: string) {
    if (existingNodeIds.has(id)) return;
    nodes.push({ data: { id, label }, classes });
    existingNodeIds.add(id);
  }

  function connect(source: string, target: string, label: string, classes: string) {
    const key = JSON.stringify([source, target, label, classes]);
    edges.set(key, { data: { source, target, label }, classes });
  }

  for (const relations of relationships.values()) {
    for (const { subjectId, objectId, label } of relations) {
      if (subjectId !== objectId) {
        ensureNode(subjectId, subjectId, 'object-node');
        ensureNode(objectId, objectId, 'object-node');
        connect(subjectId, objectId, `IS ${label} OF`, 'relationship-connection');
      }
    }
  }

  for (const { user, email, role, resourceInstance } of roleAssignments) {
    ensureNode(user, `${user} ${email}`.trim(), 'user-node');
    if (role !== 'No Role Assigned' && resourceInstance !== 'No Resource Instance') {
      ensureNode(resourceInstance, resourceInstance, ResourceInstanceClass);
      connect(user, resourceInstance, role, 'user-edge');
    }
  }
  return { nodes, edges: [...edges.values()] };
};
