import React from 'react';
import { describe, expect, it, vi } from 'vitest';
import { render } from 'ink-testing-library';
import Login from '#src/commands/login';
import delay from 'delay';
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
    const exitSpy = vi.spyOn(process, 'exit').mockImplementation((() => {}) as never);
    try {
      const { lastFrame } = render(
        <Login
          options={{
            apiKey: 'permit_key_'.concat('a'.repeat(96)),
            region: 'eu',
          }}
        />,
      );
      await delay(200);
      const squash = (text: string | undefined) => (text ?? '').replaceAll(/\s+/gu, '');
      expect(squash(lastFrame())).toContain(squash(EU_REGION_RETIRED_MESSAGE));
      expect(lastFrame()).not.toContain('Logging in');
      expect(fetch).not.toHaveBeenCalled();
      expect(keytar.setPassword).not.toHaveBeenCalled();
      expect(exitSpy).toHaveBeenCalledWith(1);
    } finally {
      exitSpy.mockRestore();
    }
  });
});
