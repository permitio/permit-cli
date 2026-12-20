import { Text } from 'ink';
import React from 'react';
import { render } from 'ink-testing-library';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import Create from '#src/commands/env/create';
import * as AuthProvider from '#src/components/AuthProvider';
import * as CreateEnvComponent from '#src/components/env/CreateEnvComponent';

// Mock the components
vi.mock('#src/components/AuthProvider', () => ({
  AuthProvider: vi.fn(({ children }) => children),
}));

vi.mock('#src/components/env/CreateEnvComponent', () => ({
  default: vi.fn(() => <Text>Mocked CreateEnvComponent</Text>),
}));

describe('env create command', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('renders with default options', () => {
    const options = {
      apiKey: undefined,
      name: undefined,
      envKey: undefined,
      description: undefined,
    };

    render(<Create options={options} />);

    // Check AuthProvider was called with correct props
    expect(AuthProvider.AuthProvider).toHaveBeenCalledWith(
      expect.objectContaining({
        permit_key: undefined,
        scope: 'project',
      }),
      expect.anything(),
    );

    // Check CreateEnvComponent was called with the right first argument
    expect(CreateEnvComponent.default).toHaveBeenNthCalledWith(
      1,
      {
        name: undefined,
        envKey: undefined,
        description: undefined,
      },
      expect.anything(),
    );
  });

  it('passes options correctly to CreateEnvComponent', () => {
    const options = {
      apiKey: 'test-key',
      name: 'Test Environment',
      envKey: 'test_env',
      description: 'Test description',
    };

    render(<Create options={options} />);

    // Check AuthProvider was called with correct props
    expect(AuthProvider.AuthProvider).toHaveBeenCalledWith(
      expect.objectContaining({
        permit_key: 'test-key',
        scope: 'project',
      }),
      expect.anything(),
    );

    // Check CreateEnvComponent was called with the right first argument
    expect(CreateEnvComponent.default).toHaveBeenNthCalledWith(
      1,
      {
        name: 'Test Environment',
        envKey: 'test_env',
        description: 'Test description',
      },
      expect.anything(),
    );
  });
});
