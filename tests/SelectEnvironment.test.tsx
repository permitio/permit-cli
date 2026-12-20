import { selectNext } from '#tests/utils/selectNext.js';
import React from 'react';
import { cleanup, render } from 'ink-testing-library';
import { afterEach, describe, expect, it, vi } from 'vitest';
import SelectEnvironment from '#src/components/SelectEnvironment.js';
import { useEnvironmentApi } from '#src/hooks/useEnvironmentApi.js';

vi.mock('keytar', () => {
  const demoPermitKey = 'permit_key_'.concat('a'.repeat(97));

  const keytar = {
    setPassword: vi.fn().mockResolvedValue(() => demoPermitKey),
    getPassword: vi.fn().mockResolvedValue(() => demoPermitKey),
    deletePassword: vi.fn().mockResolvedValue(demoPermitKey),
  };
  return { ...keytar, default: keytar };
});

vi.mock('#src/hooks/useEnvironmentApi.js', () => ({
  useEnvironmentApi: vi.fn(),
}));

afterEach(cleanup);

describe('SelectEnvironment Component', () => {
  it('should display loading state initially', () => {
    const mockGetEnvironments = vi.fn(() =>
      Promise.resolve({
        data: [
          { id: 'env1', name: 'Environment 1' },
          { id: 'env2', name: 'Environment 2' },
        ],
        error: null,
      }),
    );
    (useEnvironmentApi as ReturnType<typeof vi.fn>).mockReturnValue({
      getEnvironments: mockGetEnvironments,
    });

    const activeProject = { label: 'Project 1', value: 'proj1' };

    const { lastFrame } = render(
      <SelectEnvironment
        accessToken="test_token"
        cookie="test_cookie"
        activeProject={activeProject}
        onComplete={vi.fn()}
        onError={vi.fn()}
      />,
    );

    expect(lastFrame()).toMatch(/Loading Environments.../u);
  });

  it('should display environments after loading', async () => {
    const mockGetEnvironments = vi.fn(() =>
      Promise.resolve({
        data: [
          { id: 'env1', name: 'Environment 1' },
          { id: 'env2', name: 'Environment 2' },
        ],
        error: null,
      }),
    );
    (useEnvironmentApi as ReturnType<typeof vi.fn>).mockReturnValue({
      getEnvironments: mockGetEnvironments,
    });

    const onComplete = vi.fn();
    const activeProject = { label: 'Project 1', value: 'proj1' };

    const { stdin, lastFrame } = render(
      <SelectEnvironment
        accessToken="test_token"
        cookie="test_cookie"
        activeProject={activeProject}
        onComplete={onComplete}
        onError={vi.fn()}
      />,
    );

    await vi.waitFor(() => expect(lastFrame()).toContain('Select an environment'));
    await selectNext({ stdin, lastFrame }, 'Environment 1', 'Environment 2');
    await vi.waitFor(() => expect(onComplete).toHaveBeenCalledOnce());
    expect(onComplete).toHaveBeenCalledWith({
      label: 'Environment 2',
      value: 'env2',
    });
  });

  it('should handle errors when fetching environments fails', async () => {
    const mockGetEnvironments = vi.fn(() =>
      Promise.resolve({
        data: undefined,
        error: 'Network error',
      }),
    );
    (useEnvironmentApi as ReturnType<typeof vi.fn>).mockReturnValue({
      getEnvironments: mockGetEnvironments,
    });

    const onError = vi.fn();
    const activeProject = { label: 'Project 1', value: 'proj1' };

    render(
      <SelectEnvironment
        accessToken="test_token"
        cookie="test_cookie"
        activeProject={activeProject}
        onComplete={vi.fn()}
        onError={onError}
      />,
    );

    await vi.waitFor(() => expect(onError).toHaveBeenCalledOnce());
    expect(onError).toHaveBeenCalledWith(
      'Failed to load environments for project "Project 1". Reason: Network error. Please check your network connection or credentials and try again.',
    );
  });

  it('should handle empty environment list gracefully', async () => {
    const mockGetEnvironments = vi.fn(() =>
      Promise.resolve({
        data: [],
        error: null,
      }),
    );
    (useEnvironmentApi as ReturnType<typeof vi.fn>).mockReturnValue({
      getEnvironments: mockGetEnvironments,
    });

    const onError = vi.fn();
    const activeProject = { label: 'Project 1', value: 'proj1' };

    const { lastFrame } = render(
      <SelectEnvironment
        accessToken="test_token"
        cookie="test_cookie"
        activeProject={activeProject}
        onComplete={vi.fn()}
        onError={onError}
      />,
    );

    await vi.waitFor(() => expect(lastFrame()).toMatch(/Select an environment/u));
    expect(lastFrame()).not.toMatch(/Environment 1/u);
    expect(lastFrame()).not.toMatch(/Environment 2/u);
    expect(onError).not.toHaveBeenCalled();
  });
});
