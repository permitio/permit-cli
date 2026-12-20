import { setImmediate } from 'node:timers/promises';
import { stripVTControlCharacters } from 'node:util';
import React from 'react';
import { cleanup, render } from 'ink-testing-library';
import RepositoryKey from '#src/components/gitops/RepositoryKey.js';
import SSHKey from '#src/components/gitops/SSHKey.js';
import BranchName from '#src/components/gitops/BranchName.js';
import GitHub from '#src/commands/gitops/create/github.js';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useProjectAPI } from '#src/hooks/useProjectAPI.js';
import { usePolicyGitReposApi } from '#src/hooks/usePolicyGitReposApi.js';

vi.mock('keytar', () => {
  const demoPermitKey = 'permit_key_'.concat('a'.repeat(97));

  const keytar = {
    setPassword: vi.fn().mockResolvedValue(() => demoPermitKey),
    getPassword: vi.fn().mockResolvedValue(() => demoPermitKey),
    deletePassword: vi.fn().mockResolvedValue(demoPermitKey),
  };
  return { ...keytar, default: keytar };
});

const demoPermitKey = 'permit_key_'.concat('a'.repeat(97));

vi.mock('clipboardy', () => ({
  default: {
    writeSync: vi.fn(),
  },
}));
vi.mock('#src/lib/auth.js', async () => {
  const original = await vi.importActual('#src/lib/auth.js');
  return {
    ...original,
    loadAuthToken: vi.fn(() => demoPermitKey),
  };
});

vi.mock('#src/hooks/useProjectAPI.js', () => ({
  useProjectAPI: vi.fn(),
}));

vi.mock('#src/lib/gitops/utils.ts', () => ({
  generateSSHKey: vi.fn(() => ({
    publicKey:
      ' ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAIEYpTS7khEGR+PDWsNveNP6ffFNEhoRwrG0+DckrqaJT help@permit.io',
    privateKey:
      ' ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAIEYpTS7khEGR+PDWsNveNP6ffFNEhoRwrG0+DckrqaJT help@permit.io',
  })),
}));

vi.mock('#src/hooks/usePolicyGitReposApi.js', () => ({
  usePolicyGitReposApi: vi.fn(() => ({
    getRepoList: vi.fn(),
    configurePermit: vi.fn(),
  })),
}));

vi.mock('#src/hooks/useApiKeyApi', async () => {
  const original = await vi.importActual('#src/hooks/useApiKeyApi');

  return {
    ...original,
    useApiKeyApi: () => ({
      getApiKeyScope: vi.fn().mockResolvedValue({
        data: {
          environment_id: 'env1',
          project_id: 'proj1',
          organization_id: 'org1',
        },
        error: null,
        status: 200,
      }),
      getProjectEnvironmentApiKey: vi.fn().mockResolvedValue({
        data: { secret: 'test-secret' },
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

const enter = '\r';

const arrowDown = '\u001B[B';

afterEach(cleanup);

async function submitInput(
  stdin: ReturnType<typeof render>['stdin'],
  lastFrame: ReturnType<typeof render>['lastFrame'],
  value: string,
) {
  await setImmediate();
  if (value) {
    stdin.write(value);
    await vi.waitFor(() => expect(lastFrame()).toContain(value));
  }
  stdin.write(enter);
}

describe('RepositoryKey  Component', () => {
  it('should call onRepoKeySubmit with the correct value', async () => {
    vi.mocked(usePolicyGitReposApi).mockReturnValue({
      getRepoList: vi.fn(() =>
        Promise.resolve({
          data: [
            { status: 'active', key: 'repo1' },
            { status: 'active', key: 'repo2' },
          ],
          error: null,
          status: 200,
        }),
      ),
    });

    const onRepoKeySubmit = vi.fn();
    const onError = vi.fn();
    const projectName = 'project1';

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
    const { stdin, lastFrame } = render(
      <RepositoryKey
        projectName={projectName}
        onRepoKeySubmit={onRepoKeySubmit}
        onError={onError}
      />,
    );
    await vi.waitFor(() => expect(lastFrame()).toContain('Enter Your RepositoryKey :'));
    const repoKey = 'repo3';
    await submitInput(stdin, lastFrame, repoKey);
    await vi.waitFor(() => expect(onRepoKeySubmit).toHaveBeenCalledOnce());
  });
  it('should call onError', async () => {
    vi.mocked(usePolicyGitReposApi).mockReturnValue({
      getRepoList: vi.fn(() =>
        Promise.resolve({
          data: [
            { status: 'active', key: 'repo1' },
            { status: 'active', key: 'repo2' },
          ],
          error: null,
          status: 200,
        }),
      ),
    });
    const onRepoKeySubmit = vi.fn();
    const onError = vi.fn();
    const projectName = 'project1';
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
    const { stdin, lastFrame } = render(
      <RepositoryKey
        projectName={projectName}
        onRepoKeySubmit={onRepoKeySubmit}
        onError={onError}
      />,
    );
    await vi.waitFor(() => expect(lastFrame()).toContain('Enter Your RepositoryKey :'));
    const repoKey = '';
    await submitInput(stdin, lastFrame, repoKey);
    await vi.waitFor(() => expect(onError).toHaveBeenCalledOnce());
  });
  it('Invalid RepoKey Error ', async () => {
    vi.mocked(usePolicyGitReposApi).mockReturnValue({
      getRepoList: vi.fn(() =>
        Promise.resolve({
          data: [
            { status: 'active', key: 'repo1' },
            { status: 'active', key: 'repo2' },
          ],
          error: null,
          status: 200,
        }),
      ),
    });
    const onRepoKeySubmit = vi.fn();
    const onError = vi.fn();
    const projectName = 'project1';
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
    const { stdin, lastFrame } = render(
      <RepositoryKey
        projectName={projectName}
        onRepoKeySubmit={onRepoKeySubmit}
        onError={onError}
      />,
    );

    await vi.waitFor(() => expect(lastFrame()).toContain('Enter Your RepositoryKey :'));
    const repoKey = 'Invalid RepoKey';
    await submitInput(stdin, lastFrame, repoKey);
    await vi.waitFor(() => expect(onError).toHaveBeenCalledOnce());
  });
  it('Existing repoKey name', async () => {
    vi.mocked(usePolicyGitReposApi).mockReturnValue({
      getRepoList: vi.fn(() =>
        Promise.resolve({
          data: [
            { status: 'active', key: 'repo1' },
            { status: 'active', key: 'repo2' },
          ],
          error: null,
          status: 200,
        }),
      ),
    });
    const onRepoKeySubmit = vi.fn();
    const onError = vi.fn();
    const projectName = 'project1';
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
    const { stdin, lastFrame } = render(
      <RepositoryKey
        projectName={projectName}
        onRepoKeySubmit={onRepoKeySubmit}
        onError={onError}
      />,
    );
    await vi.waitFor(() => expect(lastFrame()).toContain('Enter Your RepositoryKey :'));
    const repoKey = 'repo1';
    await submitInput(stdin, lastFrame, repoKey);
    await vi.waitFor(() => expect(onError).toHaveBeenCalledOnce());
  });
});

describe('SSHKey Component', () => {
  it('should call onSSHKeySubmit with the correct value', async () => {
    const onSSHKeySubmit = vi.fn();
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
    const onError = vi.fn();
    const { stdin, lastFrame } = render(
      <SSHKey onSSHKeySubmit={onSSHKeySubmit} onError={onError} />,
    );
    const frameString = lastFrame()?.toString() ?? '';

    // Assertion
    expect(frameString).toMatch(/SSH Key Generated./u);
    expect(frameString).toMatch(/Copy The Public Key to Github:/u);

    const sshUrl = 'git@github.com:user/repository.git';
    await submitInput(stdin, lastFrame, sshUrl);
    await vi.waitFor(() => expect(onSSHKeySubmit).toHaveBeenCalledOnce());
    expect(onSSHKeySubmit).toHaveBeenCalledWith(
      expect.stringMatching(/ssh-(?:ed25519|rsa|ecdsa-sha2-[a-z0-9-]+) [A-Za-z0-9+/=]+ [\w.@+-]+/u),
      sshUrl,
    );
  });
  it("should call onError with 'Please enter a valid SSH URL' for empty value", async () => {
    const onSSHKeySubmit = vi.fn();
    const onError = vi.fn();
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
    const { stdin, lastFrame } = render(
      <SSHKey onSSHKeySubmit={onSSHKeySubmit} onError={onError} />,
    );
    const frameString = lastFrame()?.toString() ?? '';

    // Assertion
    expect(frameString).toMatch(/SSH Key Generated./u);
    expect(frameString).toMatch(/Copy The Public Key to Github:/u);

    const sshUrl = '';
    await submitInput(stdin, lastFrame, sshUrl);
    await vi.waitFor(() => expect(onError).toHaveBeenCalledOnce());
    expect(onError).toHaveBeenCalledWith('Please enter a valid SSH URL');
  });
  it("should call onError with 'Please enter a valid SSH URL' for invalid value", async () => {
    const onSSHKeySubmit = vi.fn();
    const onError = vi.fn();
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
    const { stdin, lastFrame } = render(
      <SSHKey onSSHKeySubmit={onSSHKeySubmit} onError={onError} />,
    );
    const frameString = lastFrame()?.toString() ?? '';

    // Assertion
    expect(frameString).toMatch(/SSH Key Generated./u);
    expect(frameString).toMatch(/Copy The Public Key to Github:/u);

    const sshUrl = 'invalid_url';
    await submitInput(stdin, lastFrame, sshUrl);
    await vi.waitFor(() => expect(onError).toHaveBeenCalledOnce());
    expect(onError).toHaveBeenCalledWith('Please enter a valid SSH URL');
  });
});

describe('Branch Name component', () => {
  it('should call onBranchSubmit with the correct value', async () => {
    const onBranchSubmit = vi.fn();
    const onError = vi.fn();
    const { stdin, lastFrame } = render(
      <BranchName onBranchSubmit={onBranchSubmit} onError={onError} />,
    );
    const frameString = lastFrame()?.toString() ?? '';
    expect(frameString).toMatch(/Enter the Branch Name:/u);
    const branchName = 'branch1';
    await submitInput(stdin, lastFrame, branchName);
    await vi.waitFor(() => expect(onBranchSubmit).toHaveBeenCalledOnce());
    expect(onBranchSubmit).toHaveBeenCalledWith(branchName);
  });
  it("should call onError with 'Please enter a valid branch name' for empty value", async () => {
    const onBranchSubmit = vi.fn();
    const onError = vi.fn();
    const { stdin, lastFrame } = render(
      <BranchName onBranchSubmit={onBranchSubmit} onError={onError} />,
    );
    const frameString = lastFrame()?.toString() ?? '';
    expect(frameString).toMatch(/Enter the Branch Name:/u);
    const branchName = '';
    await submitInput(stdin, lastFrame, branchName);
    await vi.waitFor(() => expect(onError).toHaveBeenCalledOnce());
    expect(onError).toHaveBeenCalledWith('Please enter a valid branch name');
  });
});

describe('GitHub Complete Flow', () => {
  beforeEach(() => {
    vi.mocked(useProjectAPI).mockReturnValue({
      getProjects: vi.fn().mockResolvedValue({
        data: [
          { id: 'proj1', name: 'Project 1' },
          { id: 'proj2', name: 'Project 2' },
        ],
        error: null,
      }),
    });
  });

  it('starts the configuration wizard with no arguments', async () => {
    const { lastFrame } = render(<GitHub options={{}} />);
    await vi.waitFor(() => expect(lastFrame()).toContain('GitOps Configuration Wizard - GitHub'));
  });

  it.each([
    {
      status: 'valid',
      inactive: false,
      message: 'Your GitOps is configured successfully and will be activated once validated',
    },
    {
      status: 'invalid',
      inactive: false,
      message: 'Invalid configuration. Please check the configuration and try again.',
    },
    {
      status: 'valid',
      inactive: true,
      message: 'To complete the setup, remember to activate it later',
    },
  ])(
    'handles repository status=$status with inactive=$inactive',
    async ({ status, inactive, message }) => {
      const configurePermit = vi
        .fn()
        .mockResolvedValue({ data: { status }, error: null, status: 200 });
      vi.mocked(usePolicyGitReposApi).mockReturnValue({
        getRepoList: vi.fn().mockResolvedValue({
          data: [
            { status: 'active', key: 'repo1' },
            { status: 'active', key: 'repo2' },
          ],
          error: null,
          status: 200,
        }),
        configurePermit,
      });

      const { stdin, lastFrame } = render(<GitHub options={{ apiKey: demoPermitKey, inactive }} />);
      expect(lastFrame()).toContain('Loading Token');
      await vi.waitFor(() => expect(lastFrame()).toContain('Project 2'));
      expect(lastFrame()).toContain('GitOps Configuration Wizard - GitHub');
      await setImmediate();
      const frame = () => stripVTControlCharacters(lastFrame() ?? '');
      await vi.waitFor(() => expect(frame()).toMatch(/\S +Project 1/u));
      stdin.write(arrowDown);
      await vi.waitFor(() => expect(frame()).toMatch(/\S +Project 2/u));
      await setImmediate();
      stdin.write(enter);

      await vi.waitFor(() => expect(lastFrame()).toContain('Enter Your RepositoryKey :'));
      await submitInput(stdin, lastFrame, 'repo3');

      const url = 'git@github.com:user/repository.git';
      await vi.waitFor(() => expect(lastFrame()).toContain('SSH Key Generated.'));
      await submitInput(stdin, lastFrame, url);

      await vi.waitFor(() => expect(lastFrame()).toContain('Enter the Branch Name:'));
      await submitInput(stdin, lastFrame, 'main');
      await vi.waitFor(() => expect(lastFrame()).toContain(message));
      expect(configurePermit).toHaveBeenCalledExactlyOnceWith(
        'proj2',
        expect.objectContaining({
          key: 'repo3',
          url,
          mainBranchName: 'main',
          activateWhenValidated: !inactive,
        }),
      );
    },
  );
});
