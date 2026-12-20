import React from 'react';
import { cleanup, render } from 'ink-testing-library';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import List from '#src/commands/api/users/list.js';
import Assign from '#src/commands/api/users/assign.js';
import Unassign from '#src/commands/api/users/unassign.js';

const demoPermitKey = 'permit_key_'.concat('a'.repeat(97));

globalThis.fetch = vi.fn();
vi.mock('keytar', () => {
  const keytar = {
    setPassword: vi.fn(),
    getPassword: vi.fn(),
    deletePassword: vi.fn(),
  };
  return { ...keytar, default: keytar };
});

vi.mock('#src/hooks/useApiKeyApi', async () => {
  const original = await vi.importActual('#src/hooks/useApiKeyApi');

  return {
    ...original,
    useApiKeyApi: () => ({
      getApiKeyScope: vi.fn().mockResolvedValue({
        response: {
          environment_id: 'env1',
          project_id: 'proj1',
          organization_id: 'org1',
        },
        error: null,
        status: 200,
      }),
      getProjectEnvironmentApiKey: vi.fn().mockResolvedValue({
        response: { secret: 'test-secret' },
        error: null,
      }),
      validateApiKeyScope: vi.fn().mockResolvedValue({
        valid: true,
        scope: {
          environment_id: 'env1',
          project_id: 'proj1',
          organization_id: 'org1',
        },
        error: null,
      }),
    }),
  };
});

vi.mock('#src/lib/auth.js', async () => {
  const original = await vi.importActual('#src/lib/auth.js');
  return {
    ...original,
    loadAuthToken: vi.fn(() => demoPermitKey),
  };
});

afterEach(cleanup);

describe('API Users List Command', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('should render users list successfully', async () => {
    (fetch as any).mockResolvedValue({
      ok: true,
      json: async () => ({
        success: true,
        data: [
          {
            key: 'user1',
            email: 'test@test.com',
            first_name: 'Test',
            last_name: 'User',
            roles: [],
          },
        ],
        total_count: 1,
        page: 1,
      }),
    });

    // Vi.mocked(useApiKeyApi).mockReturnValue({
    // 	ValidateApiKeyScope: vi.fn(() =>
    // 		Promise.resolve({
    // 			Valid: true,
    // 			Scope: {
    // 				Project_id: 'proj1',
    // 				Environment_id: 'env1',
    // 				Organization_id: 'org1',
    // 			},
    // 			Error: null,
    // 		}),
    // 	),
    // 	GetProjectEnvironmentApiKey: vi.fn(),
    // 	GetApiKeyScope: vi.fn(),
    // 	GetApiKeyList: vi.fn(),
    // 	GetApiKeyById: vi.fn(),
    // 	ValidateApiKey: vi.fn(),
    // 	CreateApiKey: vi.fn(),
    // });

    const options = {
      apiKey: demoPermitKey,
      page: 1,
      perPage: 10,
      all: false,
      expandKey: false,
    };

    const { lastFrame } = render(<List options={options} />);
    expect(lastFrame()?.toString()).toMatch(/Loading Token/u);

    await vi.waitFor(() => expect(lastFrame()).toMatch(/Showing 1 items/u));
  });

  it('should handle fetch errors', async () => {
    (fetch as any).mockResolvedValue({
      ok: false,
      text: async () => 'Failed to fetch users',
    });

    // Vi.mocked(useApiKeyApi).mockReturnValue({
    // 	ValidateApiKeyScope: vi.fn(() =>
    // 		Promise.resolve({
    // 			Valid: true,
    // 			Scope: {
    // 				Project_id: 'proj1',
    // 				Environment_id: 'env1',
    // 				Organization_id: 'org1',
    // 			},
    // 			Error: null,
    // 		}),
    // 	),
    // 	GetProjectEnvironmentApiKey: vi.fn(),
    // 	GetApiKeyScope: vi.fn(),
    // 	GetApiKeyList: vi.fn(),
    // 	GetApiKeyById: vi.fn(),
    // 	ValidateApiKey: vi.fn(),
    // 	CreateApiKey: vi.fn(),
    // });

    const options = {
      apiKey: demoPermitKey,
      page: 1,
      perPage: 10,
      all: false,
      expandKey: false,
    };

    const { lastFrame } = render(<List options={options} />);
    expect(lastFrame()?.toString()).toMatch(/Loading Token/u);
    await vi.waitFor(() => expect(lastFrame()?.toString()).toMatch(/Error/u));
  });
});

describe('API Users Commands', () => {
  describe('Assign Role Command', () => {
    it('should assign role successfully', async () => {
      (fetch as any).mockResolvedValue({
        ok: true,
        json: async () => ({
          success: true,
          data: {
            user: 'user1',
            role: 'admin',
            tenant: 'tenant1',
          },
        }),
      });

      const options = {
        apiKey: demoPermitKey,
        user: 'user1',
        role: 'admin',
        tenant: 'tenant1',
      };

      const { lastFrame } = render(<Assign options={options} />);
      expect(lastFrame()?.toString()).toMatch(/Loading Token/u);

      await vi.waitFor(() => expect(lastFrame()).toMatch(/completed successfully/u));
    });
  });

  describe('Unassign Role Command', () => {
    it('should unassign role successfully', async () => {
      (fetch as any).mockResolvedValue({
        ok: true,
        json: async () => ({
          success: true,
        }),
      });

      const options = {
        apiKey: demoPermitKey,
        user: 'user1',
        role: 'admin',
        tenant: 'tenant1',
      };

      const { lastFrame } = render(<Unassign options={options} />);
      expect(lastFrame()?.toString()).toMatch(/Loading Token/u);

      await vi.waitFor(() => expect(lastFrame()).toMatch(/completed successfully/u));
    });
  });
});
