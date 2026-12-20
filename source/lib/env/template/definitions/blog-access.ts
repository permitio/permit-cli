import type { Template } from '#src/lib/env/template/definitions.js';

export const blogAccess: Template = {
  resources: [
    {
      key: 'comment',
      name: 'comment',
      description: 'resource for managing access to post comments',
      actions: {
        create: { name: 'create' },
        update: { name: 'update' },
        delete: { name: 'delete' },
        read: { name: 'read' },
      },
      attributes: {},
    },
    {
      key: 'post',
      name: 'post',
      description: 'resource representing a post entity and its access actions',
      actions: {
        delete: { name: 'delete' },
        create: { name: 'create' },
        update: { name: 'update' },
        read: { name: 'read' },
      },
      attributes: { premium: { type: 'string', description: 'Premium' } },
    },
  ],
  userAttributes: [],
  roles: [{ key: 'reader', name: 'reader', permissions: ['post:read'] }],
  resourceRoles: [
    {
      key: 'editor',
      name: 'editor',
      permissions: ['update', 'create', 'read'],
      resource: 'comment',
    },
    {
      key: 'admin',
      name: 'admin',
      permissions: ['update', 'delete', 'create', 'read'],
      resource: 'post',
    },
    { key: 'editor', name: 'editor', permissions: ['create', 'read', 'update'], resource: 'post' },
  ],
  relations: [{ key: 'parent', name: 'parent', subject_resource: 'post', resource: 'comment' }],
  derivations: [
    {
      on_resource: 'post',
      resource: 'comment',
      role: 'editor',
      to_role: 'editor',
      linked_by_relation: 'parent',
      when: { no_direct_roles_on_object: false },
    },
  ],
  sets: [
    {
      key: 'premium',
      name: 'premium',
      resource: 'post',
      type: 'resourceset',
      conditions: { allOf: [{ allOf: [{ 'resource.premium': { equals: 'true' } }] }] },
    },
  ],
  rules: [],
};
