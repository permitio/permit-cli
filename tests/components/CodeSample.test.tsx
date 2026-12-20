import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render } from 'ink-testing-library';
import React from 'react';
import CodeSample, { options } from '#src/commands/test/generate/code-sample.js';
import { saveFile } from '#src/utils/fileSaver.js';

vi.mock('#src/components/AuthProvider.js', () => ({
  useAuth: () => ({ authToken: 'stored-test-key', loading: false }),
}));
vi.mock('#src/utils/fileSaver.js', () => ({ saveFile: vi.fn() }));

describe('Test code samples', () => {
  const initialExitCode = process.exitCode;

  beforeEach(() => {
    process.exitCode = undefined;
    vi.stubEnv('PERMIT_API_KEY', 'test-environment-key');
    vi.mocked(saveFile).mockReset().mockResolvedValue({ error: null });
  });

  afterEach(() => {
    cleanup();
    vi.unstubAllEnvs();
    process.exitCode = initialExitCode;
  });

  it.each(['jest', 'vitest', 'pytest'] as const)(
    'reads the key at runtime for %s samples printed to the terminal',
    async framework => {
      const { lastFrame } = render(<CodeSample options={options.parse({ framework })} />);
      await vi.waitFor(() => expect(lastFrame()).toContain('PERMIT_API_KEY'));
      expect(lastFrame()).not.toContain('stored-test-key');
      expect(lastFrame()).not.toContain('test-environment-key');
      expect(lastFrame()).toContain('authz-test.json');
      expect(lastFrame()).toContain('http://localhost:7766');
      expect(saveFile).not.toHaveBeenCalled();
      await vi.waitFor(() => expect(process.exitCode).toBe(0));
    },
  );

  it.each(['jest', 'vitest', 'pytest'] as const)(
    'quotes the file path and PDP URL in %s samples',
    async framework => {
      const configPath = String.raw`C:\data\policy "one".json`;
      const pdpUrl = 'http://localhost:7766/"dev"';
      const args = options.parse({ framework, configPath, pdpUrl, path: 'sample' });
      render(<CodeSample options={args} />);
      await vi.waitFor(() => expect(saveFile).toHaveBeenCalledOnce());
      const code = vi.mocked(saveFile).mock.calls[0]?.[1];
      expect(code).toContain(JSON.stringify(configPath));
      expect(code).toContain(JSON.stringify(pdpUrl));
    },
  );

  it('keeps credentials out of saved tests', async () => {
    render(<CodeSample options={options.parse({ framework: 'pytest', path: 'check.py' })} />);
    await vi.waitFor(() => expect(saveFile).toHaveBeenCalledOnce());
    expect(saveFile).toHaveBeenCalledWith('check.py', expect.stringContaining('PERMIT_API_KEY'));
    expect(saveFile).toHaveBeenCalledWith(
      'check.py',
      expect.not.stringContaining('stored-test-key'),
    );
    await vi.waitFor(() => expect(process.exitCode).toBe(0));
  });

  it('reports a write failure without claiming the file was saved', async () => {
    vi.mocked(saveFile).mockResolvedValue({ error: 'Permission denied' });
    const { lastFrame } = render(
      <CodeSample options={options.parse({ framework: 'vitest', path: 'check.ts' })} />,
    );
    await vi.waitFor(() => expect(lastFrame()).toContain('Permission denied'));
    expect(lastFrame()).not.toContain('saved');
    await vi.waitFor(() => expect(process.exitCode).toBe(1));
  });
});
