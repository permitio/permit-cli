import { selectNext } from '#tests/utils/selectNext.js';
import React from 'react';
import { cleanup, render } from 'ink-testing-library';
import { afterEach, describe, expect, it, vi } from 'vitest';
import SelectProject from '#src/components/SelectProject.js';
import { useProjectAPI } from '#src/hooks/useProjectAPI.js';

vi.mock('keytar', () => {
  const demoPermitKey = 'permit_key_'.concat('a'.repeat(97));

  const keytar = {
    setPassword: vi.fn().mockResolvedValue(() => demoPermitKey),
    getPassword: vi.fn().mockResolvedValue(() => demoPermitKey),
    deletePassword: vi.fn().mockResolvedValue(demoPermitKey),
  };
  return { ...keytar, default: keytar };
});

vi.mock('#src/hooks/useProjectAPI.js', () => ({
  useProjectAPI: vi.fn(),
}));

afterEach(cleanup);

describe('SelectProject Component', () => {
  it('should display loading state initially', () => {
    const mockGetProjects = vi.fn(() =>
      Promise.resolve({
        data: [
          { id: 'proj1', name: 'Project 1' },
          { id: 'proj2', name: 'Project 2' },
        ],
        error: null,
      }),
    );
    (useProjectAPI as ReturnType<typeof vi.fn>).mockReturnValue({
      getProjects: mockGetProjects,
    });

    const { lastFrame } = render(
      <SelectProject
        accessToken="test_token"
        cookie="test_cookie"
        onComplete={vi.fn()}
        onError={vi.fn()}
      />,
    );

    expect(lastFrame()).toMatch(/Loading Projects.../u);
  });

  it('should display projects after loading', async () => {
    const mockGetProjects = vi.fn(() =>
      Promise.resolve({
        data: [
          { id: 'proj1', name: 'Project 1' },
          { id: 'proj2', name: 'Project 2' },
        ],
        error: null,
      }),
    );
    (useProjectAPI as ReturnType<typeof vi.fn>).mockReturnValue({
      getProjects: mockGetProjects,
    });

    const onComplete = vi.fn();
    const { stdin, lastFrame } = render(
      <SelectProject
        accessToken="test_token"
        cookie="test_cookie"
        onComplete={onComplete}
        onError={vi.fn()}
      />,
    );

    await vi.waitFor(() => expect(lastFrame()).toContain('Select a project'));
    await selectNext({ stdin, lastFrame }, 'Project 1', 'Project 2');
    await vi.waitFor(() => expect(onComplete).toHaveBeenCalledOnce());
    expect(onComplete).toHaveBeenCalledWith({
      label: 'Project 2',
      value: 'proj2',
    });
  });

  it('should handle errors when fetching projects fails', async () => {
    const mockGetProjects = vi.fn(() =>
      Promise.resolve({
        data: null,
        error: 'Network error',
      }),
    );
    (useProjectAPI as ReturnType<typeof vi.fn>).mockReturnValue({
      getProjects: mockGetProjects,
    });

    const onError = vi.fn();
    render(
      <SelectProject
        accessToken="test_token"
        cookie="test_cookie"
        onComplete={vi.fn()}
        onError={onError}
      />,
    );

    await vi.waitFor(() => expect(onError).toHaveBeenCalledOnce());
    expect(onError).toHaveBeenCalledWith(
      'Failed to load projects. Reason: Network error. Please check your network connection or credentials and try again.',
    );
  });

  it('should handle empty project list gracefully', async () => {
    const mockGetProjects = vi.fn(() =>
      Promise.resolve({
        data: [],
        error: null,
      }),
    );
    (useProjectAPI as ReturnType<typeof vi.fn>).mockReturnValue({
      getProjects: mockGetProjects,
    });

    const onError = vi.fn();
    const { lastFrame } = render(
      <SelectProject
        accessToken="test_token"
        cookie="test_cookie"
        onComplete={vi.fn()}
        onError={onError}
      />,
    );

    await vi.waitFor(() => expect(lastFrame()).toMatch(/Select a project/u));
    expect(lastFrame()).not.toMatch(/Project 1/u);
    expect(lastFrame()).not.toMatch(/Project 2/u);
    expect(onError).not.toHaveBeenCalled();
  });
});
