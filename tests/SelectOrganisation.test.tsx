import { selectNext } from '#tests/utils/selectNext.js';
import React from 'react';
import { cleanup, render } from 'ink-testing-library';
import { afterEach, describe, expect, it, vi } from 'vitest';
import SelectOrganization from '#src/components/SelectOrganization.js';
import { useOrganisationApi } from '#src/hooks/useOrganisationApi.js';

vi.mock('keytar', () => {
  const demoPermitKey = 'permit_key_'.concat('a'.repeat(97));

  const keytar = {
    setPassword: vi.fn().mockResolvedValue(() => demoPermitKey),
    getPassword: vi.fn().mockResolvedValue(() => demoPermitKey),
    deletePassword: vi.fn().mockResolvedValue(demoPermitKey),
  };
  return { ...keytar, default: keytar };
});

vi.mock('#src/hooks/useOrganisationApi.js', () => ({
  useOrganisationApi: vi.fn(),
}));

afterEach(cleanup);

describe('SelectOrganization Component', () => {
  it('should display loading state initially', () => {
    const mockGetOrgs = vi.fn(() =>
      Promise.resolve({
        data: [
          { id: 'org1', name: 'OrganizationReadWithAPIKey 1' },
          { id: 'org2', name: 'OrganizationReadWithAPIKey 2' },
        ],
        error: null,
      }),
    );
    (useOrganisationApi as ReturnType<typeof vi.fn>).mockReturnValue({
      getOrgs: mockGetOrgs,
    });

    const { lastFrame } = render(
      <SelectOrganization
        accessToken="test_token"
        cookie="test_cookie"
        onComplete={vi.fn()}
        onError={vi.fn()}
      />,
    );

    expect(lastFrame()).toMatch(/Loading Organizations.../u);
  });

  it('should display organizations after loading', async () => {
    const mockGetOrgs = vi.fn(() =>
      Promise.resolve({
        data: [
          { id: 'org1', name: 'OrganizationReadWithAPIKey 1' },
          { id: 'org2', name: 'OrganizationReadWithAPIKey 2' },
        ],
        error: null,
      }),
    );
    (useOrganisationApi as ReturnType<typeof vi.fn>).mockReturnValue({
      getOrgs: mockGetOrgs,
    });

    const onComplete = vi.fn();
    const { stdin, lastFrame } = render(
      <SelectOrganization
        accessToken="test_token"
        cookie="test_cookie"
        onComplete={onComplete}
        onError={vi.fn()}
      />,
    );

    await vi.waitFor(() => expect(lastFrame()).toContain('Select an organization'));
    await selectNext(
      { stdin, lastFrame },
      'OrganizationReadWithAPIKey 1',
      'OrganizationReadWithAPIKey 2',
    );
    await vi.waitFor(() => expect(onComplete).toHaveBeenCalledOnce());
    expect(onComplete).toHaveBeenCalledWith({
      label: 'OrganizationReadWithAPIKey 2',
      value: 'org2',
    });
  });

  it('should handle errors when fetching organizations fails', async () => {
    const mockGetOrgs = vi.fn(() =>
      Promise.resolve({
        data: null,
        error: 'Network error',
      }),
    );
    (useOrganisationApi as ReturnType<typeof vi.fn>).mockReturnValue({
      getOrgs: mockGetOrgs,
    });

    const onError = vi.fn();
    render(
      <SelectOrganization
        accessToken="test_token"
        cookie="test_cookie"
        onComplete={vi.fn()}
        onError={onError}
      />,
    );

    await vi.waitFor(() => expect(onError).toHaveBeenCalledOnce());
    expect(onError).toHaveBeenCalledWith(
      'Failed to load organizations. Reason: Network error. Please check your network connection or credentials and try again.',
    );
  });

  it('should automatically select organization if workspace is specified and matches', async () => {
    const mockGetOrgs = vi.fn(() =>
      Promise.resolve({
        data: [
          { id: 'org1', name: 'OrganizationReadWithAPIKey 1' },
          { id: 'org2', name: 'OrganizationReadWithAPIKey 2' },
        ],
        error: null,
      }),
    );
    (useOrganisationApi as ReturnType<typeof vi.fn>).mockReturnValue({
      getOrgs: mockGetOrgs,
    });

    const onComplete = vi.fn();
    const { lastFrame } = render(
      <SelectOrganization
        accessToken="test_token"
        cookie="test_cookie"
        workspace="OrganizationReadWithAPIKey 1"
        onComplete={onComplete}
        onError={vi.fn()}
      />,
    );

    await vi.waitFor(() => expect(onComplete).toHaveBeenCalledOnce());
    expect(onComplete).toHaveBeenCalledWith({
      label: 'OrganizationReadWithAPIKey 1',
      value: 'org1',
    });
    expect(lastFrame()).not.toMatch(/Select an organization/u);
  });

  it('should display an error if workspace is specified but not found', async () => {
    const mockGetOrgs = vi.fn(() =>
      Promise.resolve({
        data: [
          { id: 'org1', name: 'OrganizationReadWithAPIKey 1' },
          { id: 'org2', name: 'OrganizationReadWithAPIKey 2' },
        ],
        error: null,
      }),
    );
    (useOrganisationApi as ReturnType<typeof vi.fn>).mockReturnValue({
      getOrgs: mockGetOrgs,
    });

    const onError = vi.fn();
    const { lastFrame } = render(
      <SelectOrganization
        accessToken="test_token"
        cookie="test_cookie"
        workspace="Unknown OrganizationReadWithAPIKey"
        onComplete={vi.fn()}
        onError={onError}
      />,
    );

    await vi.waitFor(() => expect(onError).toHaveBeenCalledOnce());
    expect(onError).toHaveBeenCalledWith(
      'Organization "Unknown OrganizationReadWithAPIKey" not found. Please ensure the name is correct and try again.',
    );
    expect(lastFrame()).not.toMatch(/Select an organization/u);
  });
});
