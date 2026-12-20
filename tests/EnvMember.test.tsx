import React from 'react';
import { render } from 'ink-testing-library';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import Member from '#src/commands/env/member.js';
import { useApiKeyApi } from '#src/hooks/useApiKeyApi.js';
import { useMemberApi } from '#src/hooks/useMemberApi.js';
import EnvironmentSelection from '#src/components/EnvironmentSelection.js';
import delay from 'delay';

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

    await delay(100); // Allow environment selection

    stdin.write('user@example.com\n');
    await delay(50);
    stdin.write(enter);
    await delay(50);
    stdin.write(enter);
    await delay(50);
    stdin.write('dummy_name');
    await delay(50);
    stdin.write(enter);
    await delay(50);
    stdin.write('dummy_email');
    await delay(50);
    stdin.write(enter);
    await delay(100);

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

    await delay(100);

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

    const { lastFrame } = render(<Member options={{ apiKey: 'invalid_api_key' }} />);

    await delay(50); // Allow async operations to complete

    expect(lastFrame()).toMatch(/Invalid API Key/u);
    expect(process.exit).toHaveBeenCalledWith(1);
  });
});
