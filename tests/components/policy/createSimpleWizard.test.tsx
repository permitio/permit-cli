import React from 'react';
import { cleanup, render } from 'ink-testing-library';
import CreateSimpleWizard from '#src/components/policy/CreateSimpleWizard';
import { useAuth } from '#src/components/AuthProvider.js';
import { useResourcesApi } from '#src/hooks/useResourcesApi.js';
import { useRolesApi } from '#src/hooks/useRolesApi.js';
import { ResourceInput } from '#src/components/policy/ResourceInput.js';
import { ActionInput } from '#src/components/policy/ActionsInput.js';
import { RoleInput } from '#src/components/policy/RoleInput.js';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Text } from 'ink';

// Mock the hooks and components
vi.mock('#src/components/AuthProvider.js', () => ({
  useAuth: vi.fn(),
}));

vi.mock('#src/hooks/useResourcesApi.js', () => ({
  useResourcesApi: vi.fn(),
}));

vi.mock('#src/hooks/useRolesApi.js', () => ({
  useRolesApi: vi.fn(),
}));

vi.mock('#src/components/policy/ResourceInput.js', () => ({
  ResourceInput: vi.fn(() => <Text>ResourceInput Mock</Text>),
}));

vi.mock('#src/components/policy/ActionsInput.js', () => ({
  ActionInput: vi.fn(() => <Text>ActionInput Mock</Text>),
}));

vi.mock('#src/components/policy/RoleInput.js', () => ({
  RoleInput: vi.fn(() => <Text>RoleInput Mock</Text>),
}));

describe('CreateSimpleWizard', () => {
  const apiKey = 'test-api-key';
  const projectId = 'test-project-id';
  const environmentId = 'test-env-id';
  const mockCreateBulkResources = vi.fn();
  const mockCreateBulkRoles = vi.fn();

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(process, 'exit').mockImplementation(() => undefined as never);

    // Setup default mocks
    vi.mocked(useAuth).mockReturnValue({
      scope: {
        organization_id: 'test-org-id',
        project_id: projectId,
        environment_id: environmentId,
      },
    });

    vi.mocked(useResourcesApi).mockReturnValue({
      createBulkResources: mockCreateBulkResources,
    });

    vi.mocked(useRolesApi).mockReturnValue({
      createBulkRoles: mockCreateBulkRoles,
      getExistingRoles: vi.fn().mockResolvedValue(new Set()),
    });
  });

  it('passes the created resource and action to the next step in permit init', async () => {
    const onComplete = vi.fn();
    render(
      <CreateSimpleWizard
        presentResources={['document']}
        presentActions={['read']}
        presentRoles={['viewer|document:read']}
        onComplete={onComplete}
      />,
    );
    await vi.waitFor(() => expect(onComplete).toHaveBeenCalledWith('document', 'read'));
    expect(onComplete).toHaveBeenCalledOnce();
    expect(process.exit).not.toHaveBeenCalled();
  });

  it('initially renders the ResourceInput component', () => {
    render(<CreateSimpleWizard />);

    expect(vi.mocked(ResourceInput).mock.calls[0]?.[0]).toMatchObject({
      onComplete: expect.any(Function),
    });
  });

  it('transitions from resources to actions step when resources are completed', async () => {
    render(<CreateSimpleWizard />);

    // Extract the onComplete handler from ResourceInput
    const onCompleteResources = vi.mocked(ResourceInput).mock.calls[0][0].onComplete;

    // Call onComplete with sample resources
    const sampleResources = [{ key: 'resource1', name: 'Resource 1', actions: {} }];
    onCompleteResources(sampleResources);
    await vi.waitFor(() => expect(ActionInput).toHaveBeenCalled());

    // Verify ActionInput is now rendered
    expect(vi.mocked(ActionInput).mock.calls[0]?.[0]).toMatchObject({
      onComplete: expect.any(Function),
      availableResources: ['resource1'],
    });
  });

  it('transitions from actions to roles step when actions are completed', async () => {
    render(<CreateSimpleWizard />);

    // First complete the resources step
    const onCompleteResources = vi.mocked(ResourceInput).mock.calls[0][0].onComplete;
    const sampleResources = [{ key: 'resource1', name: 'Resource 1', actions: {} }];
    onCompleteResources(sampleResources);
    await vi.waitFor(() => expect(ActionInput).toHaveBeenCalled());

    // Now complete the actions step
    const onCompleteActions = vi.mocked(ActionInput).mock.calls[0][0].onComplete;
    const sampleActions = { read: { name: 'Read' } };
    onCompleteActions(sampleActions);
    await vi.waitFor(() => expect(RoleInput).toHaveBeenCalled());

    // Verify RoleInput is now rendered
    expect(vi.mocked(RoleInput).mock.calls[0]?.[0]).toMatchObject({
      availableActions: ['read'],
      availableResources: ['resource1'],
      onComplete: expect.any(Function),
    });
  });

  it('displays processing message when submitting role data', async () => {
    const { lastFrame } = render(<CreateSimpleWizard />);

    // Go through the workflow to roles
    const onCompleteResources = vi.mocked(ResourceInput).mock.calls[0][0].onComplete;
    onCompleteResources([{ key: 'resource1', name: 'Resource 1', actions: {} }]);
    await vi.waitFor(() => expect(ActionInput).toHaveBeenCalled());

    const onCompleteActions = vi.mocked(ActionInput).mock.calls[0][0].onComplete;
    onCompleteActions({ read: { name: 'Read' } });
    await vi.waitFor(() => expect(RoleInput).toHaveBeenCalled());

    // Setup a promise that won't resolve immediately
    mockCreateBulkResources.mockReturnValue(new Promise(() => {}));
    mockCreateBulkRoles.mockReturnValue(new Promise(() => {}));

    // Complete the role step
    const onCompleteRoles = vi.mocked(RoleInput).mock.calls[0][0].onComplete;
    onCompleteRoles([{ name: 'admin', key: 'admin' }]);

    // Check for processing message
    await vi.waitFor(() => expect(lastFrame()).toContain('Processing your request...'));
  });

  it('handles API errors during role submission', async () => {
    const { lastFrame } = render(<CreateSimpleWizard apiKey={apiKey} />);

    // Go through the workflow to roles
    const onCompleteResources = vi.mocked(ResourceInput).mock.calls[0][0].onComplete;
    onCompleteResources([{ key: 'resource1', actions: {}, name: 'Resource 1' }]);
    await vi.waitFor(() => expect(ActionInput).toHaveBeenCalled());

    const onCompleteActions = vi.mocked(ActionInput).mock.calls[0][0].onComplete;
    onCompleteActions({ read: { name: 'Read' } });
    await vi.waitFor(() => expect(RoleInput).toHaveBeenCalled());

    // Setup API to throw an error
    const apiError = new Error('API failure');
    mockCreateBulkResources.mockRejectedValueOnce(apiError);

    // Complete the role step
    const onCompleteRoles = vi.mocked(RoleInput).mock.calls[0][0].onComplete;
    await onCompleteRoles([{ name: 'admin', key: 'admin' }]);

    // Check for error message
    await vi.waitFor(() =>
      expect(lastFrame()).toContain('[Error] Failed to create policy: API failure'),
    );
    await vi.waitFor(() => expect(process.exit).toHaveBeenCalledWith(1));
    expect(process.exit).toHaveBeenCalledOnce();
  });

  it('shows success message when APIs complete successfully', async () => {
    const { lastFrame } = render(<CreateSimpleWizard />);

    // Go through the workflow to roles
    const onCompleteResources = vi.mocked(ResourceInput).mock.calls[0][0].onComplete;
    onCompleteResources([{ key: 'resource1', name: 'Resource 1', actions: {} }]);
    await vi.waitFor(() => expect(ActionInput).toHaveBeenCalled());

    const onCompleteActions = vi.mocked(ActionInput).mock.calls[0][0].onComplete;
    onCompleteActions({ read: { name: 'Read' } });
    await vi.waitFor(() => expect(RoleInput).toHaveBeenCalled());

    // Setup APIs to succeed
    mockCreateBulkResources.mockResolvedValueOnce({});
    mockCreateBulkRoles.mockResolvedValueOnce({});

    // Complete the role step
    const onCompleteRoles = vi.mocked(RoleInput).mock.calls[0][0].onComplete;
    await onCompleteRoles([{ name: 'admin', key: 'admin' }]);

    // Check for success message
    await vi.waitFor(() =>
      expect(lastFrame()).toContain('[Success] Policy table created successfully'),
    );
    await vi.waitFor(() => expect(process.exit).toHaveBeenCalledWith(0));
    expect(process.exit).toHaveBeenCalledOnce();

    // Verify API calls were made with correct data
    expect(mockCreateBulkResources).toHaveBeenCalledWith(
      [
        expect.objectContaining({
          key: 'resource1',
          actions: { read: { name: 'Read' } },
        }),
      ],
      'add',
    );

    expect(mockCreateBulkRoles).toHaveBeenCalledWith([{ name: 'admin', key: 'admin' }], new Set());
  });
});
