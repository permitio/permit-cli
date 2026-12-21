import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render } from 'ink-testing-library';
import * as keytar from 'keytar';
import Login from '#src/commands/login';
import { loadRegion } from '#src/lib/auth';
import { setRegion } from '#src/config';

const secret = 'permit_key_'.concat('a'.repeat(97));

vi.mock('keytar', () => {
  const store = new Map<string, string>();
  const mockKeychain = {
    store,
    setPassword: vi.fn(async (_service: string, account: string, value: string) => {
      store.set(account, value);
    }),
    getPassword: vi.fn(async (_service: string, account: string) => store.get(account) ?? null),
    deletePassword: vi.fn(async (_service: string, account: string) => store.delete(account)),
  };
  return { ...mockKeychain, default: mockKeychain };
});

// Stand-ins for the browser login and the environment picker, which need the
// Network. They succeed right away so the test exercises what Login saves.
vi.mock('#src/components/LoginFlow.js', async () => {
  const { useEffect } = await import('react');
  return {
    default: ({ onSuccess }: { onSuccess: (accessToken: string, cookie: string) => void }) => {
      useEffect(() => {
        onSuccess('access-token', 'cookie');
      }, [onSuccess]);
      return null;
    },
  };
});

vi.mock('#src/components/EnvironmentSelection.js', async () => {
  const { useEffect } = await import('react');
  interface ActiveState {
    label: string;
    value: string;
  }
  return {
    default: ({
      onComplete,
    }: {
      onComplete: (
        organisation: ActiveState,
        project: ActiveState,
        environment: ActiveState,
        secret: string,
      ) => void;
    }) => {
      useEffect(() => {
        onComplete(
          { label: 'Org', value: 'org' },
          { label: 'Proj', value: 'proj' },
          { label: 'Env', value: 'env' },
          secret,
        );
      }, [onComplete]);
      return null;
    },
  };
});

const { store } = keytar as unknown as { store: Map<string, string> };

describe('Login with a retired region saved in the keychain', () => {
  const originalExitCode = process.exitCode;

  beforeEach(() => {
    store.clear();
    store.set('PERMIT_REGION', 'eu');
    setRegion('us');
    vi.clearAllMocks();
    process.exitCode = undefined;
  });

  afterEach(() => {
    cleanup();
    process.exitCode = originalExitCode;
    setRegion('us');
  });

  it('Should replace the saved eu region with us after a successful login', async () => {
    const { frames } = render(<Login options={{}} />);
    await vi.waitFor(() => expect(process.exitCode).toBe(0));

    expect(frames.join('')).toContain('Logged in to Org');
    expect(store.get('PERMIT_DEFAULT_ENV')).toBe(secret);
    expect(store.get('PERMIT_REGION')).toBe('us');
    await expect(loadRegion()).resolves.toBe('us');
  });

  it('stops before saving the region if the token write fails', async () => {
    vi.mocked(keytar.setPassword).mockRejectedValueOnce(new Error(secret));
    const loginSuccess = vi.fn();
    const { frames } = render(<Login options={{}} loginSuccess={loginSuccess} />);
    await vi.waitFor(() => expect(process.exitCode).toBe(1));
    expect(frames.join('')).toContain('Failed to save the API key');
    expect(frames.join('')).not.toContain(secret);
    expect(frames.join('')).not.toContain('Logged in to');
    expect(keytar.setPassword).toHaveBeenCalledOnce();
    expect(store.get('PERMIT_REGION')).toBe('eu');
    expect(loginSuccess).not.toHaveBeenCalled();
  });

  it('resumes the embedding command after saving both credentials without exiting', async () => {
    const loginSuccess = vi.fn();
    render(<Login options={{}} loginSuccess={loginSuccess} />);
    await vi.waitFor(() => expect(loginSuccess).toHaveBeenCalledOnce());
    expect(process.exitCode).toBeUndefined();
    expect(store.get('PERMIT_DEFAULT_ENV')).toBe(secret);
    expect(store.get('PERMIT_REGION')).toBe('us');
  });

  it('Should fail the login when the region cannot be saved', async () => {
    vi.mocked(keytar.setPassword).mockImplementationOnce(async () => {});
    vi.mocked(keytar.setPassword).mockRejectedValueOnce(new Error('keychain locked'));

    const { frames } = render(<Login options={{}} />);
    await vi.waitFor(() => expect(process.exitCode).toBe(1));

    expect(frames.join('')).toContain('Failed to save the region: keychain locked');
    expect(frames.join('')).not.toContain('Logged in to');
    expect(store.get('PERMIT_REGION')).toBe('eu');
  });
});
