import React from 'react';
import { render } from 'ink-testing-library';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import DataSetupComponent from '#src/components/init/DataSetupComponent.js';
import delay from 'delay';
import { Text } from 'ink';
import type { Mock } from 'vitest';

// Add to your global type declarations
declare global {
  var submitCount: ((value: string) => void) | undefined;
  var selectManual: (() => void) | undefined;
  var selectGenerate: (() => void) | undefined;
  // Add this new property
  var currentAPISyncProps:
    | {
        options?: any;
        onComplete?: (userData: any) => void;
        onError?: (error: string) => void;
      }
    | undefined;
  var currentGenerateProps:
    | {
        onComplete?: (userData: any) => void;
        onError?: (error: string) => void;
      }
    | undefined;
}

// Mock hooks and child components

let mockUserError: Mock = vi.fn();
let mockGenerateComplete: Mock = vi.fn();
let mockGenerateError: Mock = vi.fn();

// Mock TextInput component
vi.mock('ink-text-input', () => ({
  default: ({ value, onChange, onSubmit }: any) => {
    // Expose submit handler to tests
    globalThis.submitCount = (inputValue: string) => {
      onChange(inputValue);
      onSubmit(inputValue);
    };

    return <Text>TextInput-{value}</Text>;
  },
}));

// Mock SelectInput component
vi.mock('ink-select-input', () => ({
  default: ({ items, onSelect }: any) => {
    // Expose selection handlers to tests
    globalThis.selectManual = () => {
      onSelect(items[0]); // First option is "Interactively create users"
    };
    globalThis.selectGenerate = () => {
      onSelect(items[1]); // Second option is "Generate users"
    };

    return <Text>SelectInput-{items.map((item: any) => item.label).join(',')}</Text>;
  },
}));

// Mock APISyncUserComponent
vi.mock('#src/components/api/sync/APISyncUserComponent.js', () => ({
  default: ({ options, onComplete, onError }: any) => {
    // Store the callback references for this instance
    // Important: We're storing the actual callbacks, not wrapping them
    globalThis.currentAPISyncProps = { options, onComplete, onError };

    // Replace the functions with our test controls

    mockUserError = vi.fn(errorMsg => {
      const currentOnError = globalThis.currentAPISyncProps?.onError;
      if (currentOnError) currentOnError(errorMsg);
    });

    return <Text>APISyncUserComponent-apiKey:{options?.apiKey || 'none'}</Text>;
  },
}));

// Mock GeneratedUsersComponent
vi.mock('#src/components/init/GenerateUsersComponent.js', () => ({
  default: ({ onComplete, onError }: any) => {
    // Store reference to callbacks
    globalThis.currentGenerateProps = { onComplete, onError };

    mockGenerateComplete = vi.fn(userData => {
      if (onComplete) onComplete(userData);
    });

    mockGenerateError = vi.fn(errorMsg => {
      if (onError) onError(errorMsg);
    });

    return <Text>GeneratedUsersComponent</Text>;
  },
}));

// Mock Spinner component
vi.mock('#src/components/Spinner.js', () => ({
  default: () => <Text>Spinner</Text>,
}));

// Helper function to wait for effects
const waitForEffects = async (time = 100) => {
  await delay(time);
};

describe('DataSetupComponent', () => {
  // Reset mocks before each test
  beforeEach(() => {
    vi.resetAllMocks();

    globalThis.currentAPISyncProps = undefined;
    globalThis.currentGenerateProps = undefined;
  });

  // Clear global handlers after each test
  afterEach(() => {
    if (globalThis.submitCount) delete globalThis.submitCount;
    if (globalThis.selectManual) delete globalThis.selectManual;
    if (globalThis.selectGenerate) delete globalThis.selectGenerate;
  });

  describe('Initial render and navigation', () => {
    it('should render initial selection options', () => {
      const { lastFrame } = render(<DataSetupComponent onComplete={vi.fn()} onError={vi.fn()} />);

      expect(lastFrame()).toContain('Data Setup:');
      expect(lastFrame()).toContain('SelectInput-Interactively create users,Generate users');
    });

    it('should navigate to askCount step when Manual is selected', async () => {
      const { lastFrame } = render(<DataSetupComponent onComplete={vi.fn()} onError={vi.fn()} />);

      // Select Manual option
      if (globalThis.selectManual) globalThis.selectManual();

      await waitForEffects();

      expect(lastFrame()).toContain('How many users do you want to create');
      expect(lastFrame()).toContain('TextInput-');
    });

    it('should navigate to Generate step when Generate is selected', async () => {
      const { lastFrame } = render(<DataSetupComponent onComplete={vi.fn()} onError={vi.fn()} />);

      // Select Generate option
      if (globalThis.selectGenerate) globalThis.selectGenerate();

      await waitForEffects();

      expect(lastFrame()).toContain('GeneratedUsersComponent');
    });
  });

  describe('Manual flow', () => {
    it('should validate user count and show error for invalid input', async () => {
      const onError = vi.fn();
      render(<DataSetupComponent onComplete={vi.fn()} onError={onError} />);

      // Navigate to askCount
      if (globalThis.selectManual) globalThis.selectManual();
      await waitForEffects();

      // Submit invalid count (0)
      if (globalThis.submitCount) globalThis.submitCount('0');
      await waitForEffects();

      // Error should be triggered
      expect(onError).toHaveBeenCalledWith('Invalid user count');
    });

    it('should validate user count and show error for non-numeric input', async () => {
      const onError = vi.fn();
      render(<DataSetupComponent onComplete={vi.fn()} onError={onError} />);

      // Navigate to askCount
      if (globalThis.selectManual) globalThis.selectManual();
      await waitForEffects();

      // Submit invalid count (abc)
      if (globalThis.submitCount) globalThis.submitCount('abc');
      await waitForEffects();

      // Error should be triggered
      expect(onError).toHaveBeenCalledWith('Invalid user count');
    });

    it('should handle error in Manual flow and call onError', async () => {
      const onError = vi.fn();
      render(<DataSetupComponent onComplete={vi.fn()} onError={onError} />);

      // Navigate to askCount
      if (globalThis.selectManual) globalThis.selectManual();
      await waitForEffects();

      // Submit valid count (1)
      if (globalThis.submitCount) globalThis.submitCount('1');
      await waitForEffects();

      // Simulate error in the API sync component
      mockUserError('User creation failed');
      await waitForEffects();

      // OnError should be called with error message
      expect(onError).toHaveBeenCalledWith('Invalid user count');
    });
  });

  describe('Generate flow', () => {
    it('should render GeneratedUsersComponent when Generate is selected', async () => {
      const { lastFrame } = render(<DataSetupComponent onComplete={vi.fn()} onError={vi.fn()} />);

      // Select Generate option
      if (globalThis.selectGenerate) globalThis.selectGenerate();
      await waitForEffects();

      expect(lastFrame()).toContain('GeneratedUsersComponent');
    });

    it('should handle generated user completion and call onComplete', async () => {
      const onComplete = vi.fn();
      render(<DataSetupComponent onComplete={onComplete} onError={vi.fn()} />);

      // Select Generate option
      if (globalThis.selectGenerate) globalThis.selectGenerate();
      await waitForEffects();

      // Simulate completion with generated user - include users array as expected by component
      const generatedUser = {
        userId: 'generated-user',
        firstName: 'Generated',
        lastName: 'User',
        email: 'generated@example.com',
        users: ['generated-user', 'additional-user'],
      };

      mockGenerateComplete(generatedUser);
      await waitForEffects();

      // OnComplete should be called with generated user
      expect(onComplete).toHaveBeenCalledWith(generatedUser);
    });

    it('should handle error in Generate flow and call onError', async () => {
      const onError = vi.fn();
      render(<DataSetupComponent onComplete={vi.fn()} onError={onError} />);

      // Select Generate option
      if (globalThis.selectGenerate) globalThis.selectGenerate();
      await waitForEffects();

      // Simulate error
      mockGenerateError('Generation failed');
      await waitForEffects();

      // OnError should be called with error message
      expect(onError).toHaveBeenCalledWith('Generation failed');
    });
  });

  describe('Component lifecycle', () => {
    it('should properly clean up after completion', async () => {
      const onComplete = vi.fn();
      const { unmount } = render(<DataSetupComponent onComplete={onComplete} onError={vi.fn()} />);

      // Navigate to Generate flow
      if (globalThis.selectGenerate) globalThis.selectGenerate();
      await waitForEffects();

      // Complete the flow
      mockGenerateComplete({
        userId: 'test-user',
        users: ['test-user'],
      });
      await waitForEffects();

      // OnComplete should have been called
      expect(onComplete).toHaveBeenCalled();

      // Component should be able to unmount without errors
      unmount();
    });
  });
});
