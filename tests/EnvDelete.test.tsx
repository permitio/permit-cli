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
    expect(AuthProvider.AuthProvider).toHaveBeenCalledWith(
      expect.objectContaining({
        permit_key: undefined,
        scope: 'project',
      }),
      expect.anything(),
    );

    // Check DeleteComponent was called with correct props
    expect(DeleteComponent.default).toHaveBeenNthCalledWith(
      1,
      {
        environmentId: undefined,
        force: false,
      },
      expect.anything(),
    );
  });

  it('passes options correctly to DeleteComponent', () => {
    const options = {
      apiKey: 'test-key',
      envId: 'env456',
      force: true,
    };

    render(<Delete options={options} />);

    // Check AuthProvider was called with correct props
    expect(AuthProvider.AuthProvider).toHaveBeenCalledWith(
      expect.objectContaining({
        permit_key: 'test-key',
        scope: 'project',
      }),
      expect.anything(),
    );

    // Check DeleteComponent was called with correct props
    expect(DeleteComponent.default).toHaveBeenNthCalledWith(
      1,
      {
        environmentId: 'env456',
        force: true,
      },
      expect.anything(),
    );
  });
});
