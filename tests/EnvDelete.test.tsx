import { Text } from 'ink';
import React from 'react';
import { render } from 'ink-testing-library';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import Delete from '#src/commands/env/delete';
import * as AuthProvider from '#src/components/AuthProvider';
import * as DeleteComponent from '#src/components/env/DeleteComponent';

// Mock the components
vi.mock('#src/components/AuthProvider', () => ({
  AuthProvider: vi.fn(({ children }) => children),
}));

vi.mock('#src/components/env/DeleteComponent', () => ({
  default: vi.fn(() => <Text>Mocked DeleteComponent</Text>),
}));

describe('env delete command', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('renders with default options', () => {
    const options = {
      apiKey: undefined,
      envId: undefined,
      force: false,
    };

    render(<Delete options={options} />);

    // Check AuthProvider was called with correct props
    expect(vi.mocked(AuthProvider.AuthProvider).mock.calls[0]?.[0]).toMatchObject({
      permit_key: undefined,
      scope: 'project',
    });

    // Check DeleteComponent was called with correct props
    expect(vi.mocked(DeleteComponent.default).mock.calls[0]?.[0]).toEqual({
      environmentId: undefined,
      force: false,
    });
  });

  it('passes options correctly to DeleteComponent', () => {
    const options = {
      apiKey: 'test-key',
      envId: 'env456',
      force: true,
    };

    render(<Delete options={options} />);

    // Check AuthProvider was called with correct props
    expect(vi.mocked(AuthProvider.AuthProvider).mock.calls[0]?.[0]).toMatchObject({
      permit_key: 'test-key',
      scope: 'project',
    });

    // Check DeleteComponent was called with correct props
    expect(vi.mocked(DeleteComponent.default).mock.calls[0]?.[0]).toEqual({
      environmentId: 'env456',
      force: true,
    });
  });
});
