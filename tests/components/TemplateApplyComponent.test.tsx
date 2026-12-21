import { setImmediate } from 'node:timers/promises';
import { cleanup, render } from 'ink-testing-library';
import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import ApplyComponent from '#src/components/env/template/ApplyComponent.js';
import PolicyStepComponent from '#src/components/init/PolicyStepComponent.js';

vi.mock('#src/components/AuthProvider.js', () => ({
  useAuth: () => ({
    authToken: 'fixture',
    scope: { project_id: 'project', environment_id: 'env' },
  }),
}));

describe('Template application', () => {
  const writes: string[] = [];

  beforeEach(() => {
    writes.length = 0;
    vi.stubGlobal('fetch', async (request: Request) => {
      if (request.method === 'GET') return Response.json([]);
      const body = await request.json();
      const path = new URL(request.url).pathname;
      writes.push(path);
      if (path.endsWith('/set_rules')) {
        const subject = body.is_role ? `__autogen_${body.user_set}` : body.user_set;
        return Response.json([{ ...body, user_set: subject }]);
      }
      return Response.json({ ...body, id: 'resource-id' });
    });
  });

  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it('continues init with the selected template action and resource', async () => {
    const onComplete = vi.fn();
    const { stdin, lastFrame } = render(
      <PolicyStepComponent onComplete={onComplete} onError={vi.fn()} />,
    );
    await vi.waitFor(() => expect(stdin.listenerCount('readable')).toBeGreaterThan(0));
    stdin.write('\u001B[B');
    await vi.waitFor(() => expect(lastFrame()).toMatch(/❯\s*Apply a bundled/u));
    await setImmediate();
    stdin.write('\r');
    await vi.waitFor(() => expect(lastFrame()).toContain('blogging-platform'));
    await setImmediate();
    stdin.write('\u001B[B');
    await vi.waitFor(() => expect(lastFrame()).toMatch(/❯\s*blogging-platform/u));
    await setImmediate();
    stdin.write('\r');
    await vi.waitFor(() => expect(lastFrame()).toContain('Press Enter'));
    expect(writes).toContain('/v2/facts/project/env/set_rules');
    await setImmediate();
    stdin.write('\r');
    await vi.waitFor(() => expect(onComplete).toHaveBeenCalledWith('create', 'Comment'));
  });

  it('applies a named policy once without prompting', async () => {
    const args = <ApplyComponent template="blogging-platform" onComplete={vi.fn()} />;
    const { lastFrame, rerender } = render(args);
    await vi.waitFor(() => expect(lastFrame()).toContain('Template applied successfully'));
    rerender(args);
    await setImmediate();
    expect(writes.filter(path => path.endsWith('/set_rules'))).toHaveLength(1);
  });

  it('passes a safe error to the setup wizard', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('Bearer fixture')));
    const onError = vi.fn();
    render(<ApplyComponent template="blog-access" onError={onError} />);
    await vi.waitFor(() => expect(onError).toHaveBeenCalledWith(expect.stringContaining('retry')));
    expect(onError.mock.calls[0]?.[0]).not.toContain('fixture');
  });
});
