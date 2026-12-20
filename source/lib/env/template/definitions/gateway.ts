import type { Template } from '#src/lib/env/template/definitions.js';

export const gatewayApiAuthorization: Template = {
  resources: [
    {
      key: 'Comment',
      name: 'Comment',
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
      key: 'Category',
      name: 'Category',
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
      key: 'Article',
      name: 'Article',
      description: '',
      actions: {
        read: { name: 'read' },
        create: { name: 'create' },
        update: { name: 'update' },
        delete: { name: 'delete' },
        publish: { name: 'publish' },
      },
      attributes: { category: { type: 'string', description: 'Category' } },
    },
  ],
  userAttributes: [
    { key: 'created_at', description: '', type: 'string' },
    { key: 'last_active', description: '', type: 'string' },
    { key: 'subscription_tier', description: '', type: 'string' },
  ],
  roles: [
    {
      key: 'author',
      name: 'author',
      permissions: [
        'Comment:create',
        'Article:read',
        'Comment:read',
        'Comment:update',
        'Article:create',
        'Article:update',
        'Category:read',
      ],
    },
  ],
  resourceRoles: [],
  relations: [],
  derivations: [],
  sets: [
    {
      key: 'premium_articles',
      name: 'Premium Articles',
      resource: 'Article',
      type: 'resourceset',
      conditions: { allOf: [{ allOf: [{ 'resource.category': { equals: 'premium' } }] }] },
    },
    {
      key: 'regular_articles',
      name: 'Regular Articles',
      resource: 'Article',
      type: 'resourceset',
      conditions: { allOf: [{ allOf: [{ 'resource.category': { 'not-equals': 'premium' } }] }] },
    },
    {
      key: 'free_subscribers',
      name: 'Free Subscribers',
      type: 'userset',
      conditions: { allOf: [{ allOf: [{ 'user.subscription_tier': { equals: 'free' } }] }] },
    },
    {
      key: 'premium_subscribers',
      name: 'Premium Subscribers',
      type: 'userset',
      conditions: { allOf: [{ allOf: [{ 'user.subscription_tier': { equals: 'premium' } }] }] },
    },
  ],
  rules: [
    {
      permission: 'Article:read',
      resource_set: 'regular_articles',
      user_set: 'premium_subscribers',
      is_role: false,
      is_resource: false,
    },
    {
      permission: 'Article:read',
      resource_set: 'premium_articles',
      user_set: 'premium_subscribers',
      is_role: false,
      is_resource: false,
    },
    {
      permission: 'Article:read',
      resource_set: 'regular_articles',
      user_set: 'free_subscribers',
      is_role: false,
      is_resource: false,
    },
  ],
};
