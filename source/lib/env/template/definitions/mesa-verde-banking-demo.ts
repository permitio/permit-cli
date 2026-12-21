import type { Template } from '#src/lib/env/template/definitions.js';

export const mesaVerdeBankingDemo: Template = {
  resources: [
    {
      key: 'Wire_Transfer',
      name: 'Wire',
      description: 'Wire Transfer resource for modeling approval workflows',
      actions: {
        approve: { name: 'Approve' },
        review: { name: 'Review' },
        deny: { name: 'Deny' },
        operate: { name: 'Operate' },
        create: { name: 'Operate' },
      },
      attributes: {
        amount: { type: 'number', description: 'Amount' },
        currency: { type: 'string', description: 'Currency' },
        date: { type: 'string', description: 'Date' },
        description: { type: 'string', description: 'Description' },
        id: { type: 'string', description: 'ID' },
      },
    },
    {
      key: 'Account',
      name: 'Account',
      actions: {
        read: { name: 'Read' },
        'add-beneficiaries': { name: 'Add Beneficiaries' },
        'add-members': { name: 'Add Members' },
      },
      attributes: {},
    },
    {
      key: 'Transaction',
      name: 'Transaction',
      actions: { create: { name: 'Create' }, list: { name: 'List' } },
      attributes: {
        amount: { type: 'number', description: 'Amount' },
        currency: { type: 'string', description: 'Currency' },
        date: { type: 'string', description: 'Date' },
        description: { type: 'string', description: 'Description' },
        id: { type: 'string', description: 'ID' },
      },
    },
  ],
  userAttributes: [
    { key: 'location', description: 'Location of the user', type: 'string' },
    { key: 'strongAuth', description: 'Strong Auth enabled', type: 'bool' },
    { key: 'country', description: 'User permanent country', type: 'string' },
  ],
  roles: [
    {
      key: 'AccountOwner',
      name: 'Account Owner',
      permissions: [
        'Account:add-members',
        'Account:add-beneficiaries',
        'Account:read',
        'Transaction:list',
        'Wire_Transfer:create',
        'Wire_Transfer:approve',
      ],
    },
    {
      key: 'AccountBeneficiary',
      name: 'Account Beneficiary',
      permissions: ['Account:add-members', 'Account:read', 'Transaction:list'],
    },
    { key: 'AccountMember', name: 'Account Member', permissions: ['Account:read'] },
  ],
  resourceRoles: [
    { key: '_Approved_', name: '_Approved_', permissions: ['operate'], resource: 'Wire_Transfer' },
    {
      key: '_Reviewer_',
      name: '_Reviewer_',
      permissions: ['approve', 'deny', 'review'],
      resource: 'Wire_Transfer',
    },
    { key: 'Sender', name: 'Sender', permissions: ['list'], resource: 'Transaction' },
    { key: 'Receiver', name: 'Receiver', permissions: ['list'], resource: 'Transaction' },
  ],
  relations: [],
  derivations: [],
  sets: [
    {
      key: 'Small_Transaction',
      name: 'Small Transaction',
      resource: 'Transaction',
      type: 'resourceset',
      conditions: { allOf: [{ 'resource.amount': { 'less-than-equals': 1000 } }] },
    },
    {
      key: 'Large_Transaction',
      name: 'Large Transaction',
      resource: 'Transaction',
      type: 'resourceset',
      conditions: { allOf: [{ 'resource.amount': { 'greater-than-equals': 1000 } }] },
    },
    {
      key: 'Small_Wire',
      name: 'Small Wire',
      resource: 'Wire_Transfer',
      type: 'resourceset',
      conditions: { allOf: [{ 'resource.amount': { 'less-than-equals': 1000 } }] },
    },
    {
      key: 'Large_Wire',
      name: 'Large Wire',
      resource: 'Wire_Transfer',
      type: 'resourceset',
      conditions: { allOf: [{ 'resource.amount': { 'greater-than-equals': 1000 } }] },
    },
    {
      key: 'Safe_Owners',
      name: 'Safe Owners',
      type: 'userset',
      conditions: {
        allOf: [
          { 'user.location': { equals: { ref: 'user.country' } } },
          { 'user.roles': { array_contains: 'AccountOwner' } },
        ],
      },
    },
    {
      key: 'Unsafe_Owners',
      name: 'Unsafe Owners',
      type: 'userset',
      conditions: {
        allOf: [
          { 'user.location': { 'not-equals': { ref: 'user.country' } } },
          { 'user.roles': { array_contains: 'AccountOwner' } },
        ],
      },
    },
    {
      key: 'Strong_Auth_Owners',
      name: 'Strong Auth Owners',
      type: 'userset',
      conditions: {
        allOf: [
          { 'user.roles': { array_contains: 'AccountOwner' } },
          { 'user.strongAuth': { equals: true } },
        ],
      },
    },
  ],
  rules: [
    {
      permission: 'Transaction:create',
      resource_set: 'Large_Transaction',
      user_set: 'Safe_Owners',
      is_role: false,
      is_resource: false,
    },
    {
      permission: 'Transaction:create',
      resource_set: 'Large_Transaction',
      user_set: 'Strong_Auth_Owners',
      is_role: false,
      is_resource: false,
    },
    {
      permission: 'Transaction:create',
      resource_set: 'Small_Transaction',
      user_set: 'Unsafe_Owners',
      is_role: false,
      is_resource: false,
    },
    {
      permission: 'Transaction:create',
      resource_set: 'Small_Transaction',
      user_set: 'Safe_Owners',
      is_role: false,
      is_resource: false,
    },
    {
      permission: 'Transaction:create',
      resource_set: 'Small_Transaction',
      user_set: 'Strong_Auth_Owners',
      is_role: false,
      is_resource: false,
    },
    {
      permission: 'Transaction:create',
      resource_set: 'Small_Transaction',
      user_set: 'AccountBeneficiary',
      is_role: true,
      is_resource: false,
    },
    {
      permission: 'Wire_Transfer:create',
      resource_set: 'Small_Wire',
      user_set: 'AccountBeneficiary',
      is_role: true,
      is_resource: false,
    },
  ],
};
