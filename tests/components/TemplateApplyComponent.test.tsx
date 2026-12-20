import { setImmediate } from 'node:timers/promises';
import { render } from 'ink-testing-library';
import React from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import ApplyComponent from '#src/components/env/template/ApplyComponent.js';
import { applyTemplate } from '#src/lib/env/template/utils.js';

vi.mock('#src/components/AuthProvider.js', () => ({
  useAuth: () => ({ authToken: 'fake-key' }),
}));

vi.mock('#src/lib/env/template/utils.js', () => ({
  getFiles: () => ['first', 'second'],
  applyTemplate: vi.fn(),
}));

describe('Template application', () => {
  beforeEach(() => {
    vi.mocked(applyTemplate).mockReset().mockResolvedValue({ resource: 'post', action: 'read' });
  });

  it('applies an interactive selection and continues the setup wizard', async () => {
    const onComplete = vi.fn();
    const { stdin, lastFrame } = render(<ApplyComponent onComplete={onComplete} />);
    expect(lastFrame()).toContain('first');
    expect(lastFrame()).toContain('second');
    await vi.waitFor(() => expect(stdin.listenerCount('readable')).toBeGreaterThan(0));
    stdin.write('\u001B[B');
    await vi.waitFor(() => expect(lastFrame()).toMatch(/❯\s*second/u));
    await setImmediate();
    stdin.write('\r');
    await vi.waitFor(() => expect(lastFrame()).toContain('Press Enter'));
    expect(applyTemplate).toHaveBeenCalledWith('second', 'fake-key');
    await setImmediate();
    stdin.write('\r');
    await vi.waitFor(() => expect(onComplete).toHaveBeenCalledWith('post', 'read'));
  });

  it('applies a named policy once without prompting', async () => {
    const { lastFrame } = render(<ApplyComponent template="first" onComplete={vi.fn()} />);
    await vi.waitFor(() => expect(lastFrame()).toContain('Terraform applied successfully'));
    expect(applyTemplate).toHaveBeenCalledExactlyOnceWith('first', 'fake-key');
  });

  it('reports an error to the setup wizard', async () => {
    vi.mocked(applyTemplate).mockRejectedValueOnce(new Error('Install Terraform'));
    const onError = vi.fn();
    render(<ApplyComponent template="first" onError={onError} />);
    await vi.waitFor(() => expect(onError).toHaveBeenCalledWith('Install Terraform'));
  });
});
