import React from 'react';
import { render } from 'ink-testing-library';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useRolesApi } from '#src/hooks/useRolesApi.js';
import { useTenantApi } from '#src/hooks/useTenantApi.js';
import { useResourcesApi } from '#src/hooks/useResourcesApi.js';
import { useUserApi } from '#src/hooks/useUserApi.js';
import delay from 'delay';
import { GeneratePolicySnapshot } from '#src/components/test/GeneratePolicySnapshot.js';

vi.mock('#src/hooks/useRolesApi.js', () => ({
  useRolesApi: vi.fn(),
}));

vi.mock('#src/hooks/useTenantApi.js', () => ({
  useTenantApi: vi.fn(),
}));

vi.mock('#src/hooks/useResourcesApi.js', () => ({
  useResourcesApi: vi.fn(),
}));

vi.mock('#src/hooks/useUserApi.js', () => ({
  useUserApi: vi.fn(),
}));

vi.mock('keytar', () => {
  const demoPermitKey = 'permit_key_'.concat('a'.repeat(97));

  const keytar = {
    setPassword: vi.fn().mockResolvedValue(() => demoPermitKey),
    getPassword: vi.fn().mockResolvedValue(() => demoPermitKey),
    deletePassword: vi.fn().mockResolvedValue(demoPermitKey),
  };
  return { ...keytar, default: keytar };
});

beforeEach(() => {
  vi.restoreAllMocks();
  vi.spyOn(process, 'exit').mockImplementation(code => {
    console.warn(`Mocked process.exit(${code}) called`);
  });
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('GeneratePolicySnapshot', () => {
  it('should complete dry run flow successfully', async () => {
    vi.mocked(useRolesApi).mockReturnValue({
      getRoles: vi.fn(() =>
        Promise.resolve({
          data: [
            {
              key: 'role-1',
              name: 'Admin',
              permissions: ['res1:read', 'res1:write'],
            },
          ],
        }),
      ),
    });

    vi.mocked(useTenantApi).mockReturnValue({
      createTenant: vi.fn(() => Promise.resolve({ error: null })),
    });

    vi.mocked(useResourcesApi).mockReturnValue({
      getResources: vi.fn(() =>
        Promise.resolve({
          data: [
            {
              key: 'res1',
              actions: {
                read: { key: 'read' },
                write: { key: 'write' },
              },
            },
          ],
        }),
      ),
    });

    vi.mocked(useUserApi).mockReturnValue({
      createUser: vi.fn(() => Promise.resolve({ error: null })),
    });

    const { lastFrame } = render(<GeneratePolicySnapshot dryRun models={['RBAC']} />);

    await delay(1000); // Allow steps to process

    expect(lastFrame()).toMatch(/Roles found: 1/u);
    expect(lastFrame()).toMatch(/Created a new test tenant/u);
    expect(lastFrame()).toMatch(/Dry run mode!/u);

    await delay(1500);
    expect(process.exit).toHaveBeenCalledWith(1);
  }, 3000);

  it('should complete non-dry run and save to path', async () => {
    vi.mocked(useRolesApi).mockReturnValue({
      getRoles: vi.fn(() =>
        Promise.resolve({
          data: [
            {
              key: 'role-1',
              name: 'Admin',
              permissions: ['res1:read'],
            },
          ],
        }),
      ),
    });

    vi.mocked(useTenantApi).mockReturnValue({
      createTenant: vi.fn(() => Promise.resolve({ error: null })),
    });

    vi.mocked(useResourcesApi).mockReturnValue({
      getResources: vi.fn(() =>
        Promise.resolve({
          data: [
            {
              key: 'res1',
              actions: {
                read: { key: 'read' },
              },
            },
          ],
        }),
      ),
    });

    vi.mocked(useUserApi).mockReturnValue({
      createUser: vi.fn(() => Promise.resolve({ error: null })),
    });

    const { lastFrame } = render(
      <GeneratePolicySnapshot dryRun={false} models={['RBAC']} path="./test-output/config.json" />,
    );

    await delay(1000); // Wait for config to be written

    expect(lastFrame()).toMatch(/Config saved to .*test-output/u);
    await delay(1500);
    expect(process.exit).toHaveBeenCalledWith(1);
  });
});
