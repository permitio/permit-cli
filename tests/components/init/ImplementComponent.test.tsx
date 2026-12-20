import { setImmediate } from 'node:timers/promises';
import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render } from 'ink-testing-library';
import ImplementComponent from '#src/components/init/ImplementComponent.js';

vi.mock('#src/components/AuthProvider.js', () => ({
  useAuth: () => ({ authToken: 'mockedAuthToken' }),
}));

const languages = [
  ['Node.js', 'example.js'],
  ['Python', 'example.py'],
  ['Java', 'example.java'],
  ['Go', 'example.go'],
  ['Ruby', 'example.rb'],
  ['.NET (C#)', 'example.cs'],
] as const;

describe('Implementation examples', () => {
  afterEach(cleanup);

  it.each(languages)('renders %s without printing the stored key', async (language, filename) => {
    const onError = vi.fn();
    const { lastFrame, stdin } = render(
      <ImplementComponent
        action="read"
        resource="document"
        onComplete={vi.fn()}
        onError={onError}
      />,
    );
    expect(lastFrame()).toContain('Select a Language');
    await vi.waitFor(() => expect(stdin.listenerCount('readable')).toBeGreaterThan(0));
    for (const [label] of languages.slice(1)) {
      if (lastFrame()?.includes(`❯ ${language}`)) break;
      stdin.write('\u001B[B');
      await vi.waitFor(() => {
        expect(lastFrame()).toContain(`❯ ${label}`);
      });
      await setImmediate();
    }
    stdin.write('\r');
    await vi.waitFor(() => expect(lastFrame()).toContain('Implementation Example ('));
    expect(onError).not.toHaveBeenCalled();
    expect(lastFrame()).toContain(filename);
    expect(lastFrame()).toContain('PERMIT_API_KEY');
    expect(lastFrame()).toContain('document');
    expect(lastFrame()).not.toContain('mockedAuthToken');
  });
});
