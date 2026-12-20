import { vi } from 'vitest';

// Never load a native binding or read the developer's keychain in unit tests.
vi.mock('keytar', () => {
  const keychain = {
    getPassword: vi.fn().mockResolvedValue(null),
    setPassword: vi.fn(),
    deletePassword: vi.fn(),
  };
  return { ...keychain, default: keychain };
});
