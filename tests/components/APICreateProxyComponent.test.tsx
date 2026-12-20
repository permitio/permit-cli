import React from 'react';
import { render } from 'ink-testing-library';
import { Text } from 'ink';
import delay from 'delay';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import CreateProxyConfigComponent from '#src/components/api/proxy/APICreateProxyComponent';
import type { Mock } from 'vitest';

declare global {
  var submitValue: ((value: string) => void) | undefined;
}

type MockCreate = Mock<(...args: any[]) => Promise<void>>;

// ——— Mock TextInput ———
vi.mock('ink-text-input', () => ({
  default: ({ value, onChange, onSubmit }: any) => {
    globalThis.submitValue = (val: string) => {
      onChange(val);
      onSubmit(val);
    };
    return <Text>TextInput-{value}</Text>;
  },
}));

// ——— Mock Spinner ———
vi.mock('#src/components/Spinner.js', () => ({
  default: () => <Text>Spinner</Text>,
}));

// ——— Hook Mocks Placeholders ———
let mockPayload: any;
let mockParseError: string | null;
let mockStatus: string;
let mockErrorMsg: string | null;
let mockCreate: MockCreate;
let mockFormatCalls: string[];

// ——— Mock useParseProxyData ———
vi.mock('#src/hooks/useParseProxyData.js', () => ({
  useParseProxyData: () => ({
    payload: mockPayload,
    parseError: mockParseError,
  }),
}));

// ——— Mock useCreateProxy ———
vi.mock('#src/hooks/useCreateProxy.js', () => ({
  useCreateProxy: () => ({
    status: mockStatus,
    errorMessage: mockErrorMsg,
    createProxy: mockCreate,
    formatErrorMessage: (msg: string) => {
      mockFormatCalls.push(msg);
      return `Formatted: ${msg}`;
    },
    setStatus: (nextStatus: string) => {
      mockStatus = nextStatus;
    },
    setErrorMessage: (message: string | null) => {
      mockErrorMsg = message;
    },
  }),
}));

// ——— Mock useAuth ———
vi.mock('#src/components/AuthProvider.js', () => ({
  useAuth: () => ({ scope: { project_id: 'proj', environment_id: 'env' } }),
}));

const wait = (ms = 50) => delay(ms);

beforeEach(() => {
  mockPayload = { auth_mechanism: 'Basic', mapping_rules: ['r1'] };
  mockParseError = null;
  mockStatus = 'input';
  mockErrorMsg = null;
  mockCreate = vi.fn().mockResolvedValue(undefined);
  mockFormatCalls = [];
});

afterEach(() => {
  vi.clearAllMocks();
  delete globalThis.submitValue;
});

describe('CreateProxyConfigComponent', () => {
  const mappingPrompt = 'Select Authentication Mechanism:';

  it('shows auth mechanism prompt on mount if status is "processing"', async () => {
    mockStatus = 'processing';
    const { lastFrame } = render(
      <CreateProxyConfigComponent options={{ key: 'k', secret: 's', name: 'n' }} />,
    );
    await wait();
    expect(lastFrame()).toContain(mappingPrompt);
  });

  it('shows auth mechanism prompt on mount if status is "done"', async () => {
    mockStatus = 'done';
    const { lastFrame } = render(
      <CreateProxyConfigComponent options={{ key: 'k', secret: 's', name: 'n' }} />,
    );
    await wait();
    expect(lastFrame()).toContain(mappingPrompt);
  });

  it('shows auth mechanism prompt on mount if status is "error"', async () => {
    mockStatus = 'error';
    mockErrorMsg = 'bad error';
    const { lastFrame } = render(
      <CreateProxyConfigComponent options={{ key: 'k', secret: 's', name: 'n' }} />,
    );
    await wait();
    expect(mockFormatCalls).toContain('bad error');
    expect(lastFrame()).toContain(mappingPrompt);
  });

  it('shows auth mechanism prompt on mount if parseError exists', async () => {
    mockParseError = 'parse failed';
    const { lastFrame } = render(
      <CreateProxyConfigComponent options={{ key: 'k', secret: 's', name: 'n' }} />,
    );
    await wait();
    expect(lastFrame()).toContain(mappingPrompt);
  });
});
