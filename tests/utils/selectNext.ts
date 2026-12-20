import { setImmediate } from 'node:timers/promises';
import { stripVTControlCharacters } from 'node:util';
import type { render } from 'ink-testing-library';
import { expect, vi } from 'vitest';

/** Wait for Ink to display each selection before sending the next key. */
export async function selectNext(
  { stdin, lastFrame }: Pick<ReturnType<typeof render>, 'stdin' | 'lastFrame'>,
  current: string,
  next: string,
) {
  const selection = () =>
    stripVTControlCharacters(lastFrame() ?? '')
      .split('\n')
      .filter(line => /^\S +/u.test(line))
      .map(line => line.replace(/^\S +/u, ''));
  await vi.waitFor(() => expect(selection()).toContain(current));
  await setImmediate();
  stdin.write('\u001B[B');
  await vi.waitFor(() => expect(selection()).toContain(next));
  await setImmediate();
  stdin.write('\r');
}
