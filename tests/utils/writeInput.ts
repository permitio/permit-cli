import { setImmediate } from 'node:timers/promises';
import type { render } from 'ink-testing-library';
import { expect, vi } from 'vitest';

/** Send a key once Ink has mounted the input handler for the displayed prompt. */
export async function writeInput(stdin: ReturnType<typeof render>['stdin'], value: string) {
  // Ink can paint a new prompt before React replaces the previous input handler.
  await setImmediate();
  await vi.waitFor(() => expect(stdin.listenerCount('readable')).toBeGreaterThan(0));
  stdin.write(value);
}
