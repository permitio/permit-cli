import type { Template } from '#src/lib/env/template/definitions.js';

export const ormDataFiltering: Template = {
  resources: [
    {
      key: 'project',
      name: 'Project',
      description: '',
      actions: {
        read: { name: 'read' },
        create: { name: 'create' },
        update: { name: 'update' },
        delete: { name: 'delete' },
      },
      attributes: {},
    },
    {
      key: 'task',
      name: 'Task',
      description: '',
      actions: {
        read: { name: 'read' },
        create: { name: 'create' },
        update: { name: 'update' },
        delete: { name: 'delete' },
      },
      attributes: {},
    },
  ],
  userAttributes: [],
  roles: [],
  resourceRoles: [
    { key: 'Member', name: 'Member', permissions: ['read'], resource: 'project' },
    { key: 'Member', name: 'Member', permissions: ['read'], resource: 'task' },
  ],
  relations: [{ key: 'parent', name: 'parent', subject_resource: 'project', resource: 'task' }],
  derivations: [
    {
      on_resource: 'project',
      resource: 'task',
      role: 'Member',
      to_role: 'Member',
      linked_by_relation: 'parent',
      when: { no_direct_roles_on_object: false },
    },
  ],
  sets: [],
  rules: [],
};
