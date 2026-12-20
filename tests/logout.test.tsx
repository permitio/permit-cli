import { beforeEach, describe, expect, it, vi } from 'vitest';
import React from 'react';
import { render } from 'ink-testing-library';
import Logout from '#src/commands/logout';
import delay from 'delay';

vi.mock('keytar', () => {
  const keytar = {
    setPassword: vi.fn(),
    getPassword: vi.fn(), // Mocked return value
    deletePassword: vi.fn(),
  };
  return { ...keytar, default: keytar };
});
describe('Logout', () => {
  beforeEach(() => {
    vi.spyOn(process, 'exit').mockImplementation(code => {
      console.warn(`Mocked process.exit(${code})`);
    });
  });

  it('should render the logout component and call process.exit', async () => {
    const { lastFrame } = render(<Logout />);
    // Ensure initial loading text is displayed
    expect(lastFrame()).toMatch(/Cleaning session.../u);
    await delay(50);
    // Ensure process.exit was called with 0
    expect(process.exit).toHaveBeenCalledWith(0);
  });
});
