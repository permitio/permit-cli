import React from 'react';
import { render } from 'ink-testing-library';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import EnforceComponent from '#src/components/init/EnforceComponent.js';
import { Text } from 'ink';
import type { Mock } from 'vitest';

// Extend globalThis for TypeScript
declare global {
  var selectRun: (() => void) | undefined;
  var selectShow: (() => void) | undefined;
  var pdpRunComplete: (() => void) | undefined;
  var pdpRunError: ((error: string) => void) | undefined;
}

// Mock SelectInput component
vi.mock('ink-select-input', () => ({
  default: ({ items, onSelect }: any) => {
    // Expose selection handlers to tests
    globalThis.selectRun = () => {
      onSelect(items[0]); // First option is "Run PDP"
    };
    globalThis.selectShow = () => {
      onSelect(items[1]); // Second option is "Show PDP command"
    };

    return <Text>SelectInput-{items.map((item: any) => item.label).join(',')}</Text>;
  },
}));

// Mock PDPRunComponent
const mockPDPComplete: Mock = vi.fn();
const mockPDPError: Mock = vi.fn();

vi.mock('#src/components/pdp/PDPRunComponent.js', () => ({
  default: ({ dryRun, onComplete, onError }: any) => {
    // Store references to callbacks for testing
    globalThis.pdpRunComplete = () => {
      mockPDPComplete();
      if (onComplete) onComplete();
    };

    globalThis.pdpRunError = (error: string) => {
      mockPDPError(error);
      if (onError) onError(error);
    };

    return <Text>PDPRunComponent-{dryRun ? 'dryRun' : 'actual'}</Text>;
  },
}));

// Mock Spinner component
vi.mock('#src/components/Spinner.js', () => ({
  default: ({ type }: any) => <Text>Spinner-{type}</Text>,
}));

describe('EnforceComponent', () => {
  // Reset mocks before each test
  beforeEach(() => {
    vi.resetAllMocks();
  });

  // Clear global handlers after each test
  afterEach(() => {
    if (globalThis.selectRun) delete globalThis.selectRun;
    if (globalThis.selectShow) delete globalThis.selectShow;
    if (globalThis.pdpRunComplete) delete globalThis.pdpRunComplete;
    if (globalThis.pdpRunError) delete globalThis.pdpRunError;
  });

  describe('Initial render', () => {
    it('should render initial selection options', () => {
      const { lastFrame } = render(<EnforceComponent onComplete={vi.fn()} onError={vi.fn()} />);

      expect(lastFrame()).toContain('Enforce:');
      expect(lastFrame()).toContain('Run PDP ,Show PDP command');
    });
  });

  describe('Run PDP flow', () => {
    it('should navigate to run step when Run PDP is selected', async () => {
      const { lastFrame } = render(<EnforceComponent onComplete={vi.fn()} onError={vi.fn()} />);

      // Select Run PDP option
      if (globalThis.selectRun) globalThis.selectRun();

      await vi.waitFor(() => expect(lastFrame()).toContain('Running PDP...'));
      expect(lastFrame()).toContain('PDPRunComponent-actual');
    });

    it('should call onComplete when PDPRunComponent completes', async () => {
      const onComplete = vi.fn();
      render(<EnforceComponent onComplete={onComplete} onError={vi.fn()} />);

      // Navigate to run step
      if (globalThis.selectRun) globalThis.selectRun();
      await vi.waitFor(() => expect(globalThis.pdpRunComplete).toBeTypeOf('function'));

      // Simulate PDPRunComponent completion
      if (globalThis.pdpRunComplete) globalThis.pdpRunComplete();
      await vi.waitFor(() => expect(onComplete).toHaveBeenCalled());
    });

    it('should call onError when PDPRunComponent fails', async () => {
      const onError = vi.fn();
      render(<EnforceComponent onComplete={vi.fn()} onError={onError} />);

      // Navigate to run step
      if (globalThis.selectRun) globalThis.selectRun();
      await vi.waitFor(() => expect(globalThis.pdpRunComplete).toBeTypeOf('function'));

      // Simulate PDPRunComponent error
      if (globalThis.pdpRunError) globalThis.pdpRunError('PDP run failed');
      await vi.waitFor(() => expect(onError).toHaveBeenCalledWith('PDP run failed'));
    });
  });

  describe('Show PDP command flow', () => {
    it('should navigate to show step when Show PDP command is selected', async () => {
      const { lastFrame } = render(<EnforceComponent onComplete={vi.fn()} onError={vi.fn()} />);

      // Select Show PDP command option
      if (globalThis.selectShow) globalThis.selectShow();

      await vi.waitFor(() => expect(lastFrame()).toContain('PDPRunComponent-dryRun'));
    });

    it('should call onComplete when showing command completes', async () => {
      const onComplete = vi.fn();
      render(<EnforceComponent onComplete={onComplete} onError={vi.fn()} />);

      // Navigate to show step
      if (globalThis.selectShow) globalThis.selectShow();
      await vi.waitFor(() => expect(globalThis.pdpRunComplete).toBeTypeOf('function'));

      // Simulate PDPRunComponent completion
      if (globalThis.pdpRunComplete) globalThis.pdpRunComplete();
      await vi.waitFor(() => expect(onComplete).toHaveBeenCalled());
    });

    it('should call onError when showing command fails', async () => {
      const onError = vi.fn();
      render(<EnforceComponent onComplete={vi.fn()} onError={onError} />);

      // Navigate to show step
      if (globalThis.selectShow) globalThis.selectShow();
      await vi.waitFor(() => expect(globalThis.pdpRunComplete).toBeTypeOf('function'));

      // Simulate PDPRunComponent error
      if (globalThis.pdpRunError) globalThis.pdpRunError('Command generation failed');
      await vi.waitFor(() => expect(onError).toHaveBeenCalledWith('Command generation failed'));
    });
  });

  describe('Error handling', () => {
    it('should set error state and call onError', async () => {
      const onError = vi.fn();
      render(<EnforceComponent onComplete={vi.fn()} onError={onError} />);

      // Navigate to run step
      if (globalThis.selectRun) globalThis.selectRun();
      await vi.waitFor(() => expect(globalThis.pdpRunComplete).toBeTypeOf('function'));

      // Simulate error
      if (globalThis.pdpRunError) globalThis.pdpRunError('Test error');
      await vi.waitFor(() => expect(onError).toHaveBeenCalledWith('Test error'));
    });
  });
});
