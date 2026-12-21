import type { Template } from '#src/lib/env/template/definitions.js';

export const expenseApprovalSystemPolicy: Template = {
  resources: [
    {
      key: 'expense',
      name: 'Expense',
      description: 'Employee expense reports',
      actions: {
        submit: { description: 'Submit expense for approval', name: 'Submit' },
        approve: { description: 'Approve expense', name: 'Approve' },
        view: { description: 'View expense details', name: 'View' },
      },
      attributes: {
        category: {
          description: 'Expense category (travel, meals, supplies, etc)',
          type: 'string',
        },
        expense_amount: { description: 'Amount of the expense', type: 'number' },
        submitter_department: { description: 'Department of expense submitter', type: 'string' },
        urgency: { description: 'Urgency level (normal, urgent)', type: 'string' },
      },
    },
  ],
  userAttributes: [
    { key: 'spending_limit', description: 'Maximum amount user can spend', type: 'number' },
    { key: 'department', description: "User's department", type: 'string' },
    { key: 'job_level', description: "User's job level (Junior, Senior, Manager)", type: 'string' },
    { key: 'approval_limit', description: 'Maximum amount user can approve', type: 'number' },
  ],
  roles: [],
  resourceRoles: [],
  relations: [],
  derivations: [],
  sets: [
    {
      key: 'regular_employees',
      name: 'Regular Employees',
      type: 'userset',
      conditions: { allOf: [{ 'user.job_level': { in: ['Junior', 'Senior'] } }] },
    },
    {
      key: 'department_managers',
      name: 'Department Managers',
      type: 'userset',
      conditions: {
        allOf: [
          { 'user.job_level': { equals: 'Manager' } },
          { 'user.approval_limit': { 'greater-than-equals': { ref: 'resource.expense_amount' } } },
          { 'user.department': { equals: { ref: 'resource.submitter_department' } } },
        ],
      },
    },
    {
      key: 'senior_managers',
      name: 'Senior Managers',
      type: 'userset',
      conditions: {
        allOf: [
          { 'user.job_level': { equals: 'Senior Manager' } },
          { 'user.approval_limit': { 'greater-than-equals': { ref: 'resource.expense_amount' } } },
        ],
      },
    },
    {
      key: 'finance_team',
      name: 'Finance Team',
      type: 'userset',
      conditions: { allOf: [{ 'user.department': { equals: 'Finance' } }] },
    },
    {
      key: 'submittable_expenses',
      name: 'Submittable Expenses',
      resource: 'expense',
      type: 'resourceset',
      conditions: {
        allOf: [
          { 'resource.expense_amount': { 'less-than-equals': { ref: 'user.spending_limit' } } },
        ],
      },
    },
    {
      key: 'department_expenses',
      name: 'Department Expenses',
      resource: 'expense',
      type: 'resourceset',
      conditions: {
        allOf: [
          { 'resource.expense_amount': { 'less-than': 5000 } },
          { 'resource.urgency': { equals: 'normal' } },
        ],
      },
    },
    {
      key: 'high_value_expenses',
      name: 'High Value Expenses',
      resource: 'expense',
      type: 'resourceset',
      conditions: { allOf: [{ 'resource.expense_amount': { 'greater-than-equals': 5000 } }] },
    },
    {
      key: 'all_expenses',
      name: 'All Expenses',
      resource: 'expense',
      type: 'resourceset',
      conditions: { allOf: [{ 'resource.expense_amount': { 'greater-than': 0 } }] },
    },
  ],
  rules: [
    {
      permission: 'expense:submit',
      resource_set: 'submittable_expenses',
      user_set: 'regular_employees',
      is_role: false,
      is_resource: false,
    },
    {
      permission: 'expense:view',
      resource_set: 'submittable_expenses',
      user_set: 'regular_employees',
      is_role: false,
      is_resource: false,
    },
    {
      permission: 'expense:view',
      resource_set: 'department_expenses',
      user_set: 'department_managers',
      is_role: false,
      is_resource: false,
    },
    {
      permission: 'expense:approve',
      resource_set: 'department_expenses',
      user_set: 'department_managers',
      is_role: false,
      is_resource: false,
    },
    {
      permission: 'expense:view',
      resource_set: 'high_value_expenses',
      user_set: 'senior_managers',
      is_role: false,
      is_resource: false,
    },
    {
      permission: 'expense:approve',
      resource_set: 'high_value_expenses',
      user_set: 'senior_managers',
      is_role: false,
      is_resource: false,
    },
    {
      permission: 'expense:view',
      resource_set: 'all_expenses',
      user_set: 'finance_team',
      is_role: false,
      is_resource: false,
    },
    {
      permission: 'expense:approve',
      resource_set: 'all_expenses',
      user_set: 'finance_team',
      is_role: false,
      is_resource: false,
    },
  ],
};
