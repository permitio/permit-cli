import type { Template } from '#src/lib/env/template/definitions.js';

export const bloggingPlatform: Template = {
  resources: [
    {
      key: 'Comment',
      name: 'Comment',
      description: '',
      actions: {
        create: { name: 'create' },
        delete: { name: 'delete' },
        update: { name: 'update' },
        read: { name: 'read' },
      },
      attributes: {},
    },
    {
      key: 'Post',
      name: 'Post',
      description: '',
      actions: {
        delete: { name: 'delete' },
        update: { name: 'update' },
        read: { name: 'read' },
        create: { name: 'create' },
      },
      attributes: { premium: { type: 'bool', description: 'Premium' } },
    },
  ],
  userAttributes: [],
  roles: [
    {
      key: 'Admin',
      name: 'Admin',
      permissions: [
        'Post:read',
        'Comment:create',
        'Post:update',
        'Post:create',
        'Post:delete',
        'Comment:update',
        'Comment:read',
        'Comment:delete',
      ],
    },
    { key: 'Reader', name: 'Reader', permissions: ['Comment:create', 'Comment:read'] },
    { key: 'Author', name: 'Author', permissions: ['Comment:read', 'Post:read', 'Post:create'] },
    { key: 'PremiumReader', name: 'Premium Reader', permissions: ['Comment:read', 'Post:read'] },
  ],
  resourceRoles: [
    { key: 'Author', name: 'Author', permissions: ['create', 'read'], resource: 'Comment' },
    {
      key: 'Moderator',
      name: 'Moderator',
      permissions: ['update', 'create', 'delete', 'read'],
      resource: 'Comment',
    },
    {
      key: 'Author',
      name: 'Author',
      permissions: ['update', 'read', 'create', 'delete'],
      resource: 'Post',
    },
  ],
  relations: [{ key: 'parent', name: 'parent', subject_resource: 'Post', resource: 'Comment' }],
  derivations: [
    {
      on_resource: 'Post',
      resource: 'Comment',
      role: 'Author',
      to_role: 'Moderator',
      linked_by_relation: 'parent',
      when: { no_direct_roles_on_object: false },
    },
  ],
  sets: [
    {
      key: 'Free_Post',
      name: 'Free Post',
      resource: 'Post',
      type: 'resourceset',
      conditions: { allOf: [{ allOf: [{ 'resource.premium': { equals: false } }] }] },
    },
  ],
  rules: [
    {
      permission: 'Post:read',
      resource_set: 'Free_Post',
      user_set: 'Reader',
      is_role: true,
      is_resource: false,
    },
  ],
};
