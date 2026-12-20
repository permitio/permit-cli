import { setImmediate } from 'node:timers/promises';
import React from 'react';
import { cleanup, render } from 'ink-testing-library';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import Member from '#src/commands/env/member.js';
import { useApiKeyApi } from '#src/hooks/useApiKeyApi.js';
import { useMemberApi } from '#src/hooks/useMemberApi.js';
import EnvironmentSelection from '#src/components/EnvironmentSelection.js';

vi.mock('#src/hooks/useApiKeyApi', () => ({
  useApiKeyApi: vi.fn(() => ({
    validateApiKeyScope: vi.fn(),
  })),
}));

vi.mock('#src/hooks/useMemberApi.js', () => ({
  useMemberApi: vi.fn(() => ({
    inviteNewMember: vi.fn(),
  })),
}));

vi.mock('#src/components/EnvironmentSelection.js', () => ({
  __esModule: true,
  default: vi.fn(),
}));

vi.mock('keytar', () => {
  const demoPermitKey = 'permit_key_'.concat('a'.repeat(97));
  const keytar = {
    setPassword: vi.fn().mockResolvedValue(demoPermitKey),
    getPassword: vi.fn().mockResolvedValue(demoPermitKey),
    deletePassword: vi.fn().mockResolvedValue(demoPermitKey),
  };
  return { ...keytar, default: keytar };
});

beforeEach(() => {
  vi.restoreAllMocks();
  vi.spyOn(process, 'exit').mockImplementation(() => undefined as never);
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const enter = '\r';

describe('Member Component', () => {
  it('should handle successful member invite flow', async () => {
    vi.mocked(useApiKeyApi).mockReturnValue({
      validateApiKeyScope: vi.fn(() =>
        Promise.resolve({
          valid: true,
          scope: {
            organization_id: 'org1',
            project_id: 'proj1',
          },
          error: null,
        }),
      ),
    });

    vi.mocked(useMemberApi).mockReturnValue({
      inviteNewMember: vi.fn(() =>
        Promise.resolve({
          error: null,
        }),
      ),
    });

    vi.mocked(EnvironmentSelection).mockImplementation(({ onComplete }) => {
      React.useEffect(() => {
        onComplete(
          { label: 'Org1', value: 'org1' },
          { label: 'Proj1', value: 'proj1' },
          { label: 'Env1', value: 'env1' },
        );
      }, []);
      return null;
    });

    const { lastFrame, stdin } = render(<Member options={{ apiKey: 'valid_api_key' }} />);

    async function submitText(prompt: string, value: string) {
      await vi.waitFor(() => expect(lastFrame()).toContain(prompt));
      await setImmediate();
      stdin.write(value);
      await vi.waitFor(() => expect(lastFrame()).toContain(value));
      await setImmediate();
      stdin.write(enter);
    }

    await submitText('User email:', 'user@example.com');
    await vi.waitFor(() => expect(lastFrame()).toContain('Select a scope'));
    await setImmediate();
    stdin.write(enter);
    await submitText('Your name:', 'dummy_name');
    await submitText('Your email:', 'inviter@example.com');

    await vi.waitFor(() => expect(lastFrame()).toMatch(/User Invited Successfully/u));
    await vi.waitFor(() => expect(process.exit).toHaveBeenCalledWith(0));
  });
  it('should handle successful member invite flow with all flags passed', async () => {
    vi.mocked(useApiKeyApi).mockReturnValue({
      validateApiKeyScope: vi.fn(() =>
        Promise.resolve({
          valid: true,
          scope: {
            organization_id: 'org1',
            project_id: 'proj1',
          },
          error: null,
        }),
      ),
    });

    vi.mocked(useMemberApi).mockReturnValue({
      inviteNewMember: vi.fn(() =>
        Promise.resolve({
          error: null,
        }),
      ),
    });

    vi.mocked(EnvironmentSelection).mockImplementation(({ onComplete }) => {
      React.useEffect(() => {
        onComplete(
          { label: 'Org1', value: 'org1' },
          { label: 'Proj1', value: 'proj1' },
          { label: 'Env1', value: 'env1' },
        );
      }, []);
      return null;
    });

    const { lastFrame } = render(
      <Member
        options={{
          apiKey: 'valid_api_key',
          project: 'proj1',
          environment: 'env1',
          email: 'email1',
          role: 'read',
          inviterEmail: 'email2',
          inviterName: 'name1',
        }}
      />,
    );

    await vi.waitFor(() => expect(lastFrame()).toMatch(/User Invited Successfully/u));
    await vi.waitFor(() => expect(process.exit).toHaveBeenCalledWith(0));
  });

  it('should handle invalid API key gracefully', async () => {
    vi.mocked(useApiKeyApi).mockReturnValue({
      validateApiKeyScope: vi.fn(() =>
        Promise.resolve({
          valid: false,
          error: 'Invalid API Key',
        }),
      ),
    });

    const originalExitCode = process.exitCode;
    try {
      const { frames } = render(<Member options={{ apiKey: 'invalid_api_key' }} />);
      await vi.waitFor(() => expect(process.exitCode).toBe(1));
      expect(frames.join('')).toContain('Invalid API Key');
    } finally {
      process.exitCode = originalExitCode;
    }
  });
});
