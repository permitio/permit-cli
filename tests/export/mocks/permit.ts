import { vi } from 'vitest';

export const mockResources = [
  {
    key: 'document',
    name: 'Document',
    actions: { read: { name: 'Read' } },
  },
];
export const mockRoles = [
  {
    key: 'admin',
    name: 'Administrator',
    permissions: ['document:read'],
  },
];
export const mockUserAttributes = [
  {
    key: 'department',
    type: 'string',
    description: 'User department',
  },
];
export const getMockPermit = () => ({
  api: {
    resources: {
      list: vi.fn().mockResolvedValue(mockResources),
      get: vi.fn(),
    },
    roles: {
      list: vi.fn().mockResolvedValue(mockRoles),
    },
    resourceRoles: { list: vi.fn().mockResolvedValue([]) },
    resourceRelations: { list: vi.fn().mockResolvedValue([]) },
    conditionSetRules: { list: vi.fn().mockResolvedValue([]) },
    conditionSets: {
      list: vi.fn().mockResolvedValue([]),
    },
  },
});

export const mockValidateApiKeyScope = vi.fn().mockResolvedValue({
  valid: true,
  scope: {
    organization_id: 'org-123',
    project_id: 'proj-123',
    environment_id: 'env-123',
  },
});
