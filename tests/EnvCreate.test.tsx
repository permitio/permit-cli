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
    expect(vi.mocked(AuthProvider.AuthProvider).mock.calls[0]?.[0]).toMatchObject({
      permit_key: undefined,
      scope: 'project',
    });

    // Check CreateEnvComponent was called with the right first argument
    expect(vi.mocked(CreateEnvComponent.default).mock.calls[0]?.[0]).toEqual({
      name: undefined,
      envKey: undefined,
      description: undefined,
    });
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
    expect(vi.mocked(AuthProvider.AuthProvider).mock.calls[0]?.[0]).toMatchObject({
      permit_key: 'test-key',
      scope: 'project',
    });

    // Check CreateEnvComponent was called with the right first argument
    expect(vi.mocked(CreateEnvComponent.default).mock.calls[0]?.[0]).toEqual({
      name: 'Test Environment',
      envKey: 'test_env',
      description: 'Test description',
    });
  });
});
