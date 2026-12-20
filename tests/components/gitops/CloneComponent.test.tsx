import React from 'react';
import { cleanup, render } from 'ink-testing-library';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import CloneComponent from '#src/components/gitops/CloneComponent';
import { useAuth } from '#src/components/AuthProvider';
import useGitOpsCloneApi from '#src/hooks/useGitopsCloneApi';
import { useEnvironmentApi } from '#src/hooks/useEnvironmentApi';
import useExecCommand from '#src/hooks/useExecCommand';
import { Text } from 'ink';

// Create a mock select handler that we can control
let mockSelectHandler: ((value: { value: string }) => void) | null = null;

// Mock all dependencies
vi.mock('#src/components/Spinner.js', () => ({
  default: () => <Text>Spinner</Text>,
}));

vi.mock('ink-select-input', () => ({
  default: ({ items, onSelect }) => {
    mockSelectHandler = onSelect;
    return <Text>Select: {items.map((i: any) => i.label).join(', ')}</Text>;
  },
}));

vi.mock('#src/components/AuthProvider', () => ({
  useAuth: vi.fn(),
}));

vi.mock('#src/hooks/useGitopsCloneApi', () => ({
  default: vi.fn(),
}));

vi.mock('#src/hooks/useEnvironmentApi', () => ({
  useEnvironmentApi: vi.fn(),
}));

vi.mock('#src/hooks/useExecCommand', () => ({
  default: vi.fn(),
}));

// Mock process.exit
const exitMock = vi
  .spyOn(process, 'exit')
  .mockImplementation((_code?: number) => undefined as never);

describe('CloneComponent', () => {
  afterEach(cleanup);

  beforeEach(() => {
    vi.clearAllMocks();
    mockSelectHandler = null;

    // Default mock implementations
    (useAuth as any).mockReturnValue({
      scope: { project_id: 'test-project-id' },
    });

    (useGitOpsCloneApi as any).mockReturnValue({
      fetchActivePolicyRepo: vi.fn().mockResolvedValue('https://github.com/test/repo.git'),
    });

    (useEnvironmentApi as any).mockReturnValue({
      getEnvironments: vi.fn().mockResolvedValue({
        data: [
          { id: 'env1', name: 'Test Env 1', key: 'test1' },
          { id: 'env2', name: 'Test Env 2', key: 'test2' },
        ],
        error: null,
      }),
    });

    (useExecCommand as any).mockReturnValue({
      exec: vi.fn().mockResolvedValue({ stdout: 'Clone successful', stderr: '' }),
      error: null,
    });
  });

  it('shows loading state initially', () => {
    const { lastFrame } = render(<CloneComponent />);
    expect(lastFrame()).toContain('SpinnerChecking for active Git repository....');
  });

  it('shows no repository message when no repo found', async () => {
    (useGitOpsCloneApi as any).mockReturnValue({
      fetchActivePolicyRepo: vi.fn().mockResolvedValue(null),
    });

    const { lastFrame } = render(<CloneComponent />);

    await vi.waitFor(() =>
      expect(lastFrame()).toContain(
        'No active Git repository found for the project. Run `permit gitops create github` to setup GitOps on',
      ),
    );
    await vi.waitFor(() => expect(lastFrame()).toContain(' your project.'));
    await vi.waitFor(() => expect(exitMock).toHaveBeenCalledWith(1));
  });

  it('handles API error', async () => {
    (useGitOpsCloneApi as any).mockReturnValue({
      fetchActivePolicyRepo: vi.fn().mockRejectedValue(new Error('API Error')),
    });

    const { lastFrame } = render(<CloneComponent />);

    await vi.waitFor(() => expect(lastFrame()).toContain('API Error'));
    await vi.waitFor(() => expect(exitMock).toHaveBeenCalledWith(1));
  });

  it('shows environment selection in normal mode', async () => {
    const { lastFrame } = render(<CloneComponent />);

    // Check that we're showing the selection UI
    await vi.waitFor(() => expect(lastFrame()).toContain('Select:'));
    await vi.waitFor(() => expect(lastFrame()).toContain('Test Env 1'));
    await vi.waitFor(() => expect(lastFrame()).toContain('Test Env 2'));
  });

  it('handles environment selection and clones successfully', async () => {
    const { lastFrame } = render(<CloneComponent />);

    // Verify we're in selection state
    await vi.waitFor(() => expect(lastFrame()).toContain('Select:'));

    // Manually trigger selection
    await vi.waitFor(() => expect(lastFrame()).toContain('Test Env 1'));
    mockSelectHandler!({ value: 'env1' });

    await vi.waitFor(() => expect(lastFrame()).toContain('Successfully cloned the repository'));
    await vi.waitFor(() => expect(exitMock).toHaveBeenCalledWith(0));
  });

  it('handles clone error', async () => {
    (useExecCommand as any).mockReturnValue({
      exec: vi.fn().mockRejectedValue(new Error('Clone failed')),
      error: 'Clone failed',
    });

    const { lastFrame } = render(<CloneComponent />);

    // Trigger selection to start clone
    await vi.waitFor(() => expect(lastFrame()).toContain('Test Env 1'));
    mockSelectHandler!({ value: 'env1' });

    await vi.waitFor(() => expect(lastFrame()).toContain('Clone failed'));
    await vi.waitFor(() => expect(exitMock).toHaveBeenCalledWith(1));
  });

  it('handles project mode with dryRun', async () => {
    const { lastFrame } = render(<CloneComponent project dryRun />);

    await vi.waitFor(() => expect(lastFrame()).toContain('Command to execute'));
    await vi.waitFor(() =>
      expect(lastFrame()).toContain('git clone https://github.com/test/repo.git'),
    );
    await vi.waitFor(() => expect(exitMock).toHaveBeenCalledWith(0));
  });

  it('handles project mode without dryRun', async () => {
    const { lastFrame } = render(<CloneComponent project />);

    await vi.waitFor(() => expect(lastFrame()).toContain('Successfully cloned the repository'));
    await vi.waitFor(() => expect(exitMock).toHaveBeenCalledWith(0));
  });

  it('handles environment fetch error', async () => {
    (useEnvironmentApi as any).mockReturnValue({
      getEnvironments: vi.fn().mockResolvedValue({
        data: null,
        error: 'Failed to fetch environments',
      }),
    });

    const { lastFrame } = render(<CloneComponent />);

    await vi.waitFor(() => expect(lastFrame()).toContain('Failed To fetch Environments'));
    await vi.waitFor(() => expect(exitMock).toHaveBeenCalledWith(1));
  });

  it('handles empty environments list', async () => {
    (useEnvironmentApi as any).mockReturnValue({
      getEnvironments: vi.fn().mockResolvedValue({
        data: [],
        error: null,
      }),
    });

    const { lastFrame } = render(<CloneComponent />);

    await vi.waitFor(() => expect(lastFrame()).toContain('No Environments found in this project'));
    await vi.waitFor(() => expect(exitMock).toHaveBeenCalledWith(1));
  });

  it('uses provided apiKey', async () => {
    const fetchActivePolicyRepo = vi.fn().mockResolvedValue('https://github.com/test/repo.git');
    (useGitOpsCloneApi as any).mockReturnValue({ fetchActivePolicyRepo });

    render(<CloneComponent apiKey="test-api-key" />);

    await vi.waitFor(() => expect(fetchActivePolicyRepo).toHaveBeenCalledWith());
  });

  it('shows cloning state during clone operation', async () => {
    let resolveExec: (output: { stdout: string; stderr: string }) => void;
    (useExecCommand as any).mockReturnValue({
      exec: vi.fn(
        () =>
          new Promise(resolve => {
            resolveExec = resolve;
          }),
      ),
      error: null,
    });

    const { lastFrame } = render(<CloneComponent />);

    // Trigger selection
    await vi.waitFor(() => expect(lastFrame()).toContain('Test Env 1'));
    mockSelectHandler!({ value: 'env1' });

    await vi.waitFor(() => expect(lastFrame()).toContain('Cloning the Environment'));

    // Complete the clone operation
    resolveExec!({ stdout: 'Clone successful', stderr: '' });

    await vi.waitFor(() => expect(lastFrame()).toContain('Successfully cloned the repository'));
    await vi.waitFor(() => expect(exitMock).toHaveBeenCalledWith(0));
  });

  it('handles project mode clone error', async () => {
    (useExecCommand as any).mockReturnValue({
      exec: vi.fn().mockRejectedValue(new Error('Project clone failed')),
      error: 'Project clone failed',
    });

    const { lastFrame } = render(<CloneComponent project />);

    await vi.waitFor(() => expect(lastFrame()).toContain('Project clone failed'));
    await vi.waitFor(() => expect(exitMock).toHaveBeenCalledWith(1));
  });

  it('handles non-Error objects in catch blocks', async () => {
    (useGitOpsCloneApi as any).mockReturnValue({
      fetchActivePolicyRepo: vi.fn().mockRejectedValue('String error'),
    });

    const { lastFrame } = render(<CloneComponent />);

    await vi.waitFor(() => expect(lastFrame()).toContain('String error'));
    await vi.waitFor(() => expect(exitMock).toHaveBeenCalledWith(1));
  });
});
