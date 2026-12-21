import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import React from 'react';
import { cleanup, render } from 'ink-testing-library';
import Logout from '#src/commands/logout';

vi.mock('keytar', () => {
  const keytar = {
    setPassword: vi.fn(),
    getPassword: vi.fn(), // Mocked return value
    deletePassword: vi.fn(),
  };
  return { ...keytar, default: keytar };
});
describe('Logout', () => {
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  beforeEach(() => {
    vi.spyOn(process, 'exit').mockImplementation(() => undefined as never);
  });

  it('should render the logout component and call process.exit', async () => {
    const { lastFrame } = render(<Logout />);
    // Ensure initial loading text is displayed
    expect(lastFrame()).toMatch(/Cleaning session.../u);
    await vi.waitFor(() => expect(process.exit).toHaveBeenCalledWith(0));
  });
});
