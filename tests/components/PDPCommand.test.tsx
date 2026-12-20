import React from 'react';
import { execFile } from 'node:child_process';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render } from 'ink-testing-library';
import PDPRunComponent from '#src/components/pdp/PDPRunComponent.js';

vi.mock('node:child_process', () => ({
  execFile: vi.fn((_command, args, ...rest) => {
    const done = rest.at(-1);
    const stdout = args[0] === 'inspect' ? '/pdp-container\n' : 'container123\n';
    done(null, { stdout, stderr: '' });
  }),
}));

vi.mock('#src/components/AuthProvider.js', () => ({
  useAuth: () => ({ authToken: 'mock-auth-token' }),
}));

describe('PDP Component', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(process, 'exit').mockImplementation(() => undefined as never);
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(Response.json({ controlPlane: 'https://api.permit.io' })),
    );
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('exits once after starting Docker without callbacks', async () => {
    render(<PDPRunComponent />);
    await vi.waitFor(() => expect(process.exit).toHaveBeenCalledExactlyOnceWith(0));
    const launches = vi.mocked(execFile).mock.calls.filter(([, args]) => args?.[0] === 'run');
    expect(launches).toHaveLength(1);
    expect(JSON.stringify(launches[0]?.[1])).not.toContain('mock-auth-token');
    expect(launches[0]?.[2]).toMatchObject({ env: { PDP_API_KEY: 'mock-auth-token' } });
  });

  it('reports a missing Docker executable once and exits with an error', async () => {
    vi.mocked(execFile).mockImplementationOnce(() => {
      throw new Error('spawn docker ENOENT');
    });
    const { lastFrame } = render(<PDPRunComponent />);
    await vi.waitFor(() => expect(process.exit).toHaveBeenCalledExactlyOnceWith(1));
    expect(lastFrame()).toContain('Docker is not available');
    expect(lastFrame()).not.toContain('mock-auth-token');
    expect(execFile).toHaveBeenCalledOnce();
  });

  it('calls onComplete when the wait screen is skipped', async () => {
    const onComplete = vi.fn();
    render(<PDPRunComponent onComplete={onComplete} skipWaitScreen />);
    await vi.waitFor(() => expect(onComplete).toHaveBeenCalledOnce());
    expect(process.exit).not.toHaveBeenCalled();
  });

  it('waits for the user when skipWaitScreen is false', async () => {
    const onComplete = vi.fn();
    const { lastFrame } = render(
      <PDPRunComponent onComplete={onComplete} skipWaitScreen={false} />,
    );
    await vi.waitFor(() => expect(lastFrame()).toContain('Continue'));
    expect(onComplete).not.toHaveBeenCalled();
  });

  it('reports a failed configuration request before running Docker', async () => {
    vi.mocked(fetch).mockResolvedValueOnce(
      new Response(null, { status: 401, statusText: 'Unauthorized' }),
    );
    const onError = vi.fn();
    render(<PDPRunComponent onError={onError} />);
    await vi.waitFor(() =>
      expect(onError).toHaveBeenCalledWith('Failed to fetch PDP configuration: Unauthorized'),
    );
    expect(execFile).not.toHaveBeenCalled();
  });

  it('shows the command without the key or starting Docker in dry run mode', async () => {
    const { lastFrame } = render(<PDPRunComponent dryRun />);
    await vi.waitFor(() => expect(process.exit).toHaveBeenCalledExactlyOnceWith(0));
    expect(lastFrame()).toContain('Run the following command to start the PDP container');
    expect(lastFrame()).toContain('docker run');
    expect(lastFrame()).toContain('PDP_API_KEY');
    expect(lastFrame()).not.toContain('mock-auth-token');
    expect(execFile).not.toHaveBeenCalled();
  });
});
