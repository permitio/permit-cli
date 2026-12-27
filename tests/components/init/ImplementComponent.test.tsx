import { writeInput } from '#tests/utils/writeInput.js';
import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render } from 'ink-testing-library';
import ImplementComponent from '#src/components/init/ImplementComponent.js';
import { formatExample, installationCommand } from '#src/utils/init/utils.js';

vi.mock('#src/components/AuthProvider.js', () => ({
  useAuth: () => ({ authToken: 'mockedAuthToken' }),
}));

const languages = [
  ['Node.js', 'example.js', installationCommand.node],
  ['Python', 'example.py', installationCommand.python],
  ['Java', 'example.java', installationCommand.java],
  ['Go', 'example.go', installationCommand.go],
  ['Ruby', 'example.rb', installationCommand.ruby],
  ['PHP', 'example.php', installationCommand.php],
  ['.NET (C#)', 'example.cs', installationCommand.dotnet],
  ['C++', 'example.cpp', installationCommand.cpp],
  ['Erlang', 'example.erl', installationCommand.erlang],
] as const;

// Longer than the terminal of the tests, which has 100 columns.
const user = { userId: 'user123', firstName: '李'.repeat(60), lastName: 'Doe' };

describe('Implementation examples', () => {
  afterEach(cleanup);

  it.each(languages)('prints %s ready to copy', async (language, filename, installation) => {
    const onError = vi.fn();
    const { lastFrame, stdin } = render(
      <ImplementComponent
        action="read"
        resource="document"
        user={user}
        onComplete={vi.fn()}
        onError={onError}
      />,
    );
    expect(lastFrame()).toContain('Select a Language');
    for (const [label] of languages.slice(1)) {
      if (lastFrame()?.includes(`❯ ${language}`)) break;
      await writeInput(stdin, '\u001B[B');
      await vi.waitFor(() => {
        expect(lastFrame()).toContain(`❯ ${label}`);
      });
    }
    await writeInput(stdin, '\r');
    await vi.waitFor(() => expect(lastFrame()).toContain('Implementation Example ('));
    expect(onError).not.toHaveBeenCalled();
    expect(lastFrame()).toContain(filename);
    expect(lastFrame()).toContain('PERMIT_API_KEY');
    // No line is broken or has a frame around it, so the code still works when it is copied.
    expect(lastFrame()).toContain(`Installation:\n\n${installation}\n\n`);
    const example = formatExample(filename, 'read', 'document', user).trimEnd();
    expect(lastFrame()).toContain(`Code Sample:\n\n${example}\n`);
    expect(lastFrame()).not.toContain('mockedAuthToken');
  });
});
