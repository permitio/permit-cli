import React from 'react';
import { describe, expect, it, vi } from 'vitest';
import { render } from 'ink-testing-library';
import Run from '#src/commands/pdp/run';
import * as keytar from 'keytar';

vi.mock('keytar', () => {
  const mockKeychain = {
    setPassword: vi.fn(),
    getPassword: vi.fn(), // Mocked return value
    deletePassword: vi.fn(),
  };
  return { ...mockKeychain, default: mockKeychain };
});

describe('PDP Run', () => {
  it('Should render the PDP Run command', () => {
    vi.mocked(keytar.getPassword).mockReturnValue(new Promise(() => {}));
    const { lastFrame } = render(<Run options={{ opa: 8181 }} />);
    expect(lastFrame()?.toString()).toMatch(/Loading Token/u);
  });
});
