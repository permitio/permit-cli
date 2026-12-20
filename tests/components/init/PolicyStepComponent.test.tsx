import { setImmediate } from 'node:timers/promises';
import React from 'react';
import { cleanup, render } from 'ink-testing-library';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Text, useInput } from 'ink';
import PolicyStepComponent from '#src/components/init/PolicyStepComponent.js';

vi.mock('#src/components/policy/CreateSimpleWizard.js', () => ({
  default: ({ onComplete }: { onComplete: (resource: string, action: string) => void }) => {
    useInput(() => onComplete('resource-id', 'create'));
    return <Text>SimpleComponent</Text>;
  },
}));

vi.mock('#src/components/env/template/ApplyComponent.js', () => ({
  default: ({ onError }: { onError: (message: string) => void }) => {
    useInput(() => onError('Manual error triggered'));
    return <Text>TemplateComponent</Text>;
  },
}));

describe('PolicyStepComponent', () => {
  const mockOnComplete = vi.fn();
  const mockOnError = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(cleanup);

  async function chooseWizard(template: boolean) {
    const { lastFrame, stdin } = render(
      <PolicyStepComponent onComplete={mockOnComplete} onError={mockOnError} />,
    );
    await vi.waitFor(() => expect(lastFrame()).toMatch(/❯ +Create a simple policy/u));
    await setImmediate();
    if (template) {
      stdin.write('\u001B[B');
      await vi.waitFor(() => expect(lastFrame()).toMatch(/❯ +Apply a bundled template/u));
      await setImmediate();
    }
    stdin.write('\r');
    const name = template ? 'TemplateComponent' : 'SimpleComponent';
    await vi.waitFor(() => expect(lastFrame()).toContain(name));
    await setImmediate();
    return stdin;
  }

  it('renders the initial policy setup UI', () => {
    const { lastFrame } = render(
      <PolicyStepComponent onComplete={mockOnComplete} onError={mockOnError} />,
    );
    expect(lastFrame()).toContain('Policy Setup:');
  });

  it('renders simple policy creation after enter press', async () => {
    await chooseWizard(false);
  });

  it('renders template policy creation after arrow down and enter', async () => {
    await chooseWizard(true);
  });

  it('calls onError when the template wizard reports an error', async () => {
    const stdin = await chooseWizard(true);
    stdin.write('\r');
    await vi.waitFor(() => expect(mockOnError).toHaveBeenCalledWith('Manual error triggered'));
    expect(mockOnComplete).not.toHaveBeenCalled();
  });

  it('calls onComplete with the action and resource from the simple wizard', async () => {
    const stdin = await chooseWizard(false);
    stdin.write('\r');
    await vi.waitFor(() => expect(mockOnComplete).toHaveBeenCalledWith('create', 'resource-id'));
    expect(mockOnError).not.toHaveBeenCalled();
  });
});
