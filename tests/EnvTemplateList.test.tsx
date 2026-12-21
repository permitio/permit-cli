import React from 'react';
import { cleanup, render } from 'ink-testing-library';
import List from '#src/commands/env/template/list.js';
import { afterEach, expect, it, vi } from 'vitest';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

it('lists the bundled policies offline without authentication', () => {
  const fetch = vi.fn();
  vi.stubGlobal('fetch', fetch);
  const { lastFrame } = render(<List />);
  const output = lastFrame();
  expect(output).toContain('Templates List');
  expect(
    output
      ?.split('• ')
      .slice(1)
      .map(name => name.trim()),
  ).toEqual([
    'blog-access',
    'blogging-platform',
    'expense-approval-system-policy',
    'fga-tradeoffs',
    'gateway-api-authorization',
    'lmsapp',
    'mesa-verde-banking-demo',
    'orm-data-filtering',
  ]);
  expect(fetch).not.toHaveBeenCalled();
});
