import React from 'react';
import { describe, expect, it, vi } from 'vitest';
import { render } from 'ink-testing-library';
import Login from '#src/commands/login';

vi.mock('keytar', () => {
  const keytar = {
    setPassword: vi.fn(),
    getPassword: vi.fn(), // Mocked return value
    deletePassword: vi.fn(),
  };
  return { ...keytar, default: keytar };
});

vi.mock('#src/components/EnvironmentSelection.js', () => ({ default: () => null }));
describe('Login Component', () => {
  it('Should render the login component', async () => {
    const { lastFrame } = render(
      <Login options={{ apiKey: 'permit_key_'.concat('a'.repeat(96)) }} />,
    );
    expect(lastFrame()?.toString()).toMatch('Logging in');
  });
});
