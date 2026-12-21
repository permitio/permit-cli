import { writeInput } from '#tests/utils/writeInput.js';
import React from 'react';
import { cleanup, render } from 'ink-testing-library';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import SignupComponent from '#src/components/signup/SignupComponent.js';
import { useOrganisationApi } from '#src/hooks/useOrganisationApi.js';

vi.mock('@scaleway/random-name', () => ({ randomName: () => 'Demo Workspace' }));
vi.mock('#src/hooks/useOrganisationApi.js', () => ({ useOrganisationApi: vi.fn() }));

describe('SignupComponent', () => {
  const mockOnSuccess = vi.fn();
  const mockCreateOrg = vi.fn();

  beforeEach(() => {
    mockOnSuccess.mockClear();
    mockCreateOrg.mockReset().mockResolvedValue({ error: null });
    vi.mocked(useOrganisationApi).mockReturnValue({
      createOrg: mockCreateOrg,
      getOrg: vi.fn(),
      getOrgs: vi.fn(),
    });
  });

  afterEach(() => {
    cleanup();
    vi.useRealTimers();
  });

  it('should display the default organization name and allow confirmation', async () => {
    const { lastFrame, stdin } = render(
      <SignupComponent accessToken="mock-access-token" onSuccess={mockOnSuccess} />,
    );

    expect(lastFrame()).toContain('Welcome! Create your Workspace');
    expect(lastFrame()).toContain('Use the default organization name: Demo Workspace');
    await writeInput(stdin, 'y');

    await vi.waitFor(() => expect(lastFrame()).toContain('Organization: Demo_Workspace created'));
    expect(mockCreateOrg.mock.calls).toEqual([
      [{ key: 'Demo_Workspace', name: 'Demo_Workspace' }, 'mock-access-token', undefined],
    ]);
  });

  it('should allow the user to enter a custom organization name', async () => {
    const { lastFrame, stdin } = render(
      <SignupComponent accessToken="mock-access-token" onSuccess={mockOnSuccess} />,
    );

    await writeInput(stdin, 'n');
    await vi.waitFor(() => expect(lastFrame()).toContain('Enter your organization name'));
    await writeInput(stdin, 'custom-org');
    await vi.waitFor(() => expect(lastFrame()).toContain('custom-org'));
    await writeInput(stdin, '\r');

    await vi.waitFor(() => expect(lastFrame()).toContain('Organization: customorg created'));
    expect(mockCreateOrg.mock.calls).toEqual([
      [{ key: 'customorg', name: 'customorg' }, 'mock-access-token', undefined],
    ]);
  });

  it('should display a spinner while creating an organization', async () => {
    mockCreateOrg.mockReturnValue(new Promise(() => {}));
    const { lastFrame, stdin } = render(
      <SignupComponent accessToken="mock-access-token" onSuccess={mockOnSuccess} />,
    );

    await writeInput(stdin, 'y');
    await vi.waitFor(() => expect(lastFrame()).toContain('Creating your organization'));
    expect(mockOnSuccess).not.toHaveBeenCalled();
  });

  it('should handle errors and display an error message', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    mockCreateOrg.mockResolvedValue({ error: 'Mock error' });
    const { lastFrame, stdin } = render(
      <SignupComponent accessToken="mock-access-token" onSuccess={mockOnSuccess} />,
    );

    await writeInput(stdin, 'y');
    await vi.waitFor(() => expect(lastFrame()).toContain('Mock error'));
    expect(mockOnSuccess).not.toHaveBeenCalled();
  });

  it('should call onSuccess after successful organization creation', async () => {
    const { stdin } = render(
      <SignupComponent accessToken="mock-access-token" onSuccess={mockOnSuccess} />,
    );

    await writeInput(stdin, 'y');
    await vi.waitFor(() => expect(mockOnSuccess).toHaveBeenCalledOnce());
  });
});
