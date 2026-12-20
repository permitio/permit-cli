import React from 'react';
import { describe, expect, it, vi } from 'vitest';
import { render } from 'ink-testing-library';
import Login from '#src/commands/login';
import * as keytar from 'keytar';

vi.mock('keytar', () => {
  const mockKeychain = {
    setPassword: vi.fn(),
    getPassword: vi.fn(),
    deletePassword: vi.fn(),
  };
  return { ...mockKeychain, default: mockKeychain };
});

describe('Login Component with a retired region', () => {
  it('Should reject --region eu before any request', async () => {
    const { EU_REGION_RETIRED_MESSAGE } = await import('#src/config');
    globalThis.fetch = vi.fn();
    const originalExitCode = process.exitCode;
    try {
      const { frames } = render(
        <Login
          options={{
            apiKey: 'permit_key_'.concat('a'.repeat(96)),
            region: 'eu',
          }}
        />,
      );
      await vi.waitFor(() => expect(process.exitCode).toBe(1));
      const squash = (text: string | undefined) => (text ?? '').replaceAll(/\s+/gu, '');
      expect(squash(frames.join(''))).toContain(squash(EU_REGION_RETIRED_MESSAGE));
      expect(frames.join('')).not.toContain('Logging in');
      expect(fetch).not.toHaveBeenCalled();
      expect(keytar.setPassword).not.toHaveBeenCalled();
    } finally {
      process.exitCode = originalExitCode;
    }
  });
});
