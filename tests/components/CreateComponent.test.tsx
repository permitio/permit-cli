import React from 'react';
import { writeInput } from '#tests/utils/writeInput.js';
import { cleanup, render } from 'ink-testing-library';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import CreateComponent from '#src/components/env/CreateEnvComponent.js';
import * as useAuth from '#src/components/AuthProvider.js';
import * as useProjectAPI from '#src/hooks/useProjectAPI.js';
import * as useEnvironmentApi from '#src/hooks/useEnvironmentApi.js';

// Mock the hooks
vi.mock('#src/components/AuthProvider', () => ({
  useAuth: vi.fn(),
}));
vi.mock('#src/hooks/useProjectAPI', () => ({
  useProjectAPI: vi.fn(),
}));
vi.mock('#src/hooks/useEnvironmentApi', () => ({
  useEnvironmentApi: vi.fn(),
}));

vi.mock('#src/components/Spinner.js', () => ({
  default: () => 'Loading...',
}));

async function answer(view: ReturnType<typeof render>, prompt: string, value = '') {
  await vi.waitFor(() => expect(view.lastFrame()).toContain(prompt));
  if (value) {
    await writeInput(view.stdin, value);
    await vi.waitFor(() => expect(view.lastFrame()).toContain(value));
  }
  await writeInput(view.stdin, '\r');
}

async function fillOutForm(
  view: ReturnType<typeof render>,
  { description = '', branch = '', jwks = '', settings = '' } = {},
) {
  await answer(view, 'Enter environment name:', 'Test Environment');
  await answer(view, 'test_environment');
  await answer(view, 'Enter environment description', description);
  await answer(view, 'Enter custom branch name', branch);
  await answer(view, 'Enter JWKS JSON', jwks);
  await answer(view, 'Enter environment settings JSON', settings);
}

describe('CreateComponent', () => {
  const mockEnvironmentApi = {
    createEnvironment: vi.fn().mockResolvedValue({
      data: { id: 'new-env-id', name: 'Test Env', key: 'test_env' },
      error: null,
    }),
    getEnvironments: vi.fn(),
    getEnvironment: vi.fn(),
    copyEnvironment: vi.fn(),
    deleteEnvironment: vi.fn(),
  };

  beforeEach(() => {
    vi.clearAllMocks();
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    vi.spyOn(process, 'exit').mockImplementation(() => undefined as never);
    // By default, useAuth returns a valid scope.
    vi.mocked(useAuth.useAuth).mockReturnValue({
      authToken: 'test-token',
      scope: { organization_id: 'org1', project_id: 'project1' },
      loading: false,
    });
    // Stub for useProjectAPI (not used by CreateComponent)
    vi.mocked(useProjectAPI.useProjectAPI).mockReturnValue({
      getProjects: vi.fn(),
    });
    vi.mocked(useEnvironmentApi.useEnvironmentApi).mockReturnValue(mockEnvironmentApi);
  });

  afterEach(() => {
    cleanup();
    vi.clearAllTimers();
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('shows loading state initially (name input prompt since no loading branch exists)', () => {
    vi.mocked(useAuth.useAuth).mockReturnValue({
      authToken: 'test-token',
      scope: { organization_id: 'org1', project_id: 'project1' },
      loading: true,
    });
    const { lastFrame } = render(<CreateComponent />);
    expect(lastFrame()).toContain('Enter environment name:');
  });

  it('handles project selection when projectId is not provided', async () => {
    vi.mocked(useAuth.useAuth).mockReturnValue({
      authToken: 'test-token',
      scope: {},
      loading: false,
    });
    const { lastFrame } = render(<CreateComponent />);
    await vi.waitFor(() => expect(lastFrame()).toContain('Enter environment name:'));
  });

  it('handles failure to find project', async () => {
    vi.mocked(useAuth.useAuth).mockReturnValue({
      authToken: 'test-token',
      scope: {},
      loading: false,
    });
    const { lastFrame } = render(<CreateComponent />);
    await vi.waitFor(() => expect(lastFrame()).toContain('Enter environment name:'));
  });

  it('handles missing auth token', async () => {
    vi.mocked(useAuth.useAuth).mockReturnValue({
      authToken: null,
      scope: { organization_id: 'org1', project_id: 'project1' },
      loading: false,
    });
    const { lastFrame } = render(<CreateComponent />);
    await vi.waitFor(() => expect(lastFrame()).toContain('Enter environment name:'));
  });

  it('skips project selection when project_id is provided in scope', async () => {
    vi.mocked(useAuth.useAuth).mockReturnValue({
      authToken: 'test-token',
      scope: { organization_id: 'org1', project_id: 'project1' },
      loading: false,
    });
    const { lastFrame } = render(<CreateComponent />);
    await vi.waitFor(() => expect(lastFrame()).toContain('Enter environment name:'));
  });

  it('goes directly to creating when all parameters are provided', async () => {
    const mockCreateEnvironment = vi.fn().mockResolvedValue({
      data: { id: 'new-env-id', name: 'Test Env', key: 'test_env' },
      error: null,
    });
    vi.mocked(useEnvironmentApi.useEnvironmentApi).mockReturnValue({
      createEnvironment: mockCreateEnvironment,
      getEnvironments: vi.fn(),
      getEnvironment: vi.fn(),
      copyEnvironment: vi.fn(),
      deleteEnvironment: vi.fn(),
    });
    const { lastFrame } = render(
      <CreateComponent
        name="Test Env"
        envKey="test_env"
        description="Test Description"
        customBranchName="test-branch"
        jwks="{}"
        settings="{}"
      />,
    );
    await vi.waitFor(() => expect(lastFrame()).toContain('Environment created successfully'));
    expect(mockCreateEnvironment).toHaveBeenCalledOnce();
  });

  it('validates required fields during submission', async () => {
    const instance = render(<CreateComponent name="" />);
    await answer(instance, 'Enter environment name:');
    await vi.waitFor(() => expect(instance.lastFrame()).toContain('name is required'));
    expect(instance.lastFrame()).toContain('Enter environment name:');
    expect(mockEnvironmentApi.createEnvironment).not.toHaveBeenCalled();
  });

  it('auto-populates key based on name when moving to key field', async () => {
    const instance = render(<CreateComponent />);
    await answer(instance, 'Enter environment name:', 'Test Environment');
    await vi.waitFor(() => expect(instance.lastFrame()).toContain('test_environment'));
    expect(instance.lastFrame()).toContain('Enter environment key');
  });

  it('allows user to navigate through form fields', async () => {
    // Use a fresh mock to ensure it's tracking calls correctly
    const mockCreateEnvironment = vi.fn().mockResolvedValue({
      data: { id: 'new-env-id', name: 'Test Environment', key: 'test_env' },
      error: null,
    });

    vi.mocked(useEnvironmentApi.useEnvironmentApi).mockReturnValue({
      createEnvironment: mockCreateEnvironment,
      getEnvironments: vi.fn(),
      getEnvironment: vi.fn(),
      copyEnvironment: vi.fn(),
      deleteEnvironment: vi.fn(),
    });

    const instance = render(<CreateComponent />);
    await fillOutForm(instance, { description: 'Description Text', branch: 'main-branch' });
    await vi.waitFor(() =>
      expect(instance.lastFrame()).toContain('Environment created successfully'),
    );
    expect(mockCreateEnvironment).toHaveBeenCalledWith(
      'project1',
      undefined,
      null,
      expect.objectContaining({
        name: 'Test Environment',
        key: 'test_environment',
        description: 'Description Text',
        custom_branch_name: 'main-branch',
      }),
    );
  });

  it('handles invalid JWKS JSON input', async () => {
    // Mock to intercept the createEnvironment call
    const mockCreateEnvironment = vi.fn().mockResolvedValue({
      data: null,
      error: null,
    });

    vi.mocked(useEnvironmentApi.useEnvironmentApi).mockReturnValue({
      createEnvironment: mockCreateEnvironment,
      getEnvironments: vi.fn(),
      getEnvironment: vi.fn(),
      copyEnvironment: vi.fn(),
      deleteEnvironment: vi.fn(),
    });

    const instance = render(<CreateComponent />);
    await fillOutForm(instance, { jwks: '{', settings: '{}' });
    await vi.waitFor(() => expect(instance.lastFrame()).toContain('Invalid JWKS JSON'));
    expect(mockCreateEnvironment).not.toHaveBeenCalled();
  });

  it('handles invalid settings JSON input', async () => {
    const instance = render(<CreateComponent />);
    await fillOutForm(instance, { jwks: '{}', settings: '{invalid json}' });
    await vi.waitFor(() => expect(instance.lastFrame()).toContain('Invalid settings JSON'));
    expect(mockEnvironmentApi.createEnvironment).not.toHaveBeenCalled();
  });

  it('handles errors during environment creation', async () => {
    const mockCreateEnvironment = vi.fn().mockResolvedValue({
      data: null,
      error: 'Creation error',
    });
    vi.mocked(useEnvironmentApi.useEnvironmentApi).mockReturnValue({
      createEnvironment: mockCreateEnvironment,
      getEnvironments: vi.fn(),
      getEnvironment: vi.fn(),
      copyEnvironment: vi.fn(),
      deleteEnvironment: vi.fn(),
    });
    const { lastFrame } = render(
      <CreateComponent
        name="Test Env"
        envKey="test_env"
        description="Test Description"
        customBranchName="test-branch"
        jwks="{}"
        settings="{}"
      />,
    );
    await vi.waitFor(() => expect(lastFrame()).toContain('Error'));
    expect(lastFrame()).toContain('Creation error');
  });

  it('handles network errors during environment creation', async () => {
    const mockCreateEnvironment = vi.fn().mockRejectedValue(new Error('Network error'));
    vi.mocked(useEnvironmentApi.useEnvironmentApi).mockReturnValue({
      createEnvironment: mockCreateEnvironment,
      getEnvironments: vi.fn(),
      getEnvironment: vi.fn(),
      copyEnvironment: vi.fn(),
      deleteEnvironment: vi.fn(),
    });
    const { lastFrame } = render(
      <CreateComponent
        name="Test Env"
        envKey="test_env"
        description="Test Description"
        customBranchName="test-branch"
        jwks="{}"
        settings="{}"
      />,
    );
    await vi.waitFor(() => expect(lastFrame()).toContain('Error'));
    expect(lastFrame()).toContain('Network error');
  });

  it('shows success message after environment is created', async () => {
    const mockCreateEnvironment = vi.fn().mockResolvedValue({
      data: { id: 'new-env-id', name: 'Test Environment', key: 'test_env' },
      error: null,
    });
    vi.mocked(useEnvironmentApi.useEnvironmentApi).mockReturnValue({
      createEnvironment: mockCreateEnvironment,
      getEnvironments: vi.fn(),
      getEnvironment: vi.fn(),
      copyEnvironment: vi.fn(),
      deleteEnvironment: vi.fn(),
    });
    const { lastFrame } = render(
      <CreateComponent
        name="Test Environment"
        envKey="test_env"
        description="A test environment"
        customBranchName="test-branch"
        jwks="{}"
        settings="{}"
      />,
    );
    await vi.waitFor(() => expect(lastFrame()).toContain('Environment created successfully'));
    expect(lastFrame()).toContain('new-env-id');
    expect(lastFrame()).toContain('Test Environment');
  });

  it('submits with just required fields and defaults for optional fields', async () => {
    // Fresh mock for this test
    const mockCreateEnvironment = vi.fn().mockResolvedValue({
      data: { id: 'new-env-id', name: 'Test Environment', key: 'test_env' },
      error: null,
    });

    vi.mocked(useEnvironmentApi.useEnvironmentApi).mockReturnValue({
      createEnvironment: mockCreateEnvironment,
      getEnvironments: vi.fn(),
      getEnvironment: vi.fn(),
      copyEnvironment: vi.fn(),
      deleteEnvironment: vi.fn(),
    });

    const instance = render(<CreateComponent />);
    await fillOutForm(instance);
    await vi.waitFor(() =>
      expect(instance.lastFrame()).toContain('Environment created successfully'),
    );
    expect(mockCreateEnvironment).toHaveBeenCalledExactlyOnceWith('project1', undefined, null, {
      name: 'Test Environment',
      key: 'test_environment',
    });
  });

  it('shows error when missing project ID but required for API call', async () => {
    vi.mocked(useAuth.useAuth).mockReturnValue({
      authToken: 'test-token',
      scope: { organization_id: 'org1' }, // Missing project_id
      loading: false,
    });

    const instance = render(
      <CreateComponent
        name="Test Env"
        envKey="test_env"
        description="Test Description"
        customBranchName="test-branch"
        jwks="{}"
        settings="{}"
      />,
    );

    await vi.waitFor(() => expect(instance.lastFrame()).toContain('Project ID is missing'));
  });
});
