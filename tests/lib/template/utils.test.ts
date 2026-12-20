import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { applyTemplate, getFiles } from '#src/lib/env/template/utils.js';

interface Invocation {
  cwd: string;
  env?: NodeJS.ProcessEnv;
}
const { execute } = vi.hoisted(() => ({ execute: vi.fn() }));
vi.mock('node:child_process', () => ({
  execFile(
    command: string,
    args: string[],
    options: Invocation,
    done: (error: Error | null) => void,
  ) {
    execute(command, args, options).then(() => done(null), done);
  },
}));

const key = 'fake-test-credential';

afterEach(() => {
  vi.unstubAllGlobals();
  vi.resetAllMocks();
});

describe('Local Terraform templates', () => {
  it('lists only the bundled policies', () => {
    expect(getFiles()).toEqual([
      'blog-access',
      'blogging-platform',
      'expense-approval-system-policy',
      'fga-tradeoffs',
      'gateway-api-authorization',
      'mesa-verde-banking-demo',
      'orm-data-filtering',
    ]);
  });

  it.each(getFiles())(
    'applies %s without sending the key to a server or writing it to disk',
    async name => {
      const request = vi.fn();
      vi.stubGlobal('fetch', request);
      execute.mockImplementation(async (command: string, args: string[], options: Invocation) => {
        expect(command).toBe('terraform');
        expect(args.join(' ')).not.toContain(key);
        const config = readFileSync(join(options.cwd, 'config.tf'), 'utf8');
        expect(config).not.toContain(key);
        expect(config).not.toContain('{{');
        expect(config).toMatch(/api_key\s*=\s*var\.permit_api_key/u);
        expect(config).toMatch(/sensitive\s*=\s*true/u);
      });
      const policy = await applyTemplate(name, key);
      expect(policy.resource).toBeTruthy();
      expect(policy.action).toBeTruthy();
      expect(execute).toHaveBeenCalledTimes(2);
      const [init, apply] = execute.mock.calls;
      expect(init[1]).toEqual(['init', '-input=false', '-no-color']);
      expect(init[2].env).toBeUndefined();
      expect(apply[1]).toEqual(['apply', '-input=false', '-auto-approve', '-no-color']);
      expect(apply[2].env.TF_VAR_permit_api_key).toBe(key);
      expect(apply[2].cwd).toBe(init[2].cwd);
      expect(existsSync(init[2].cwd)).toBe(false);
      expect(request).not.toHaveBeenCalled();
    },
  );

  it('rejects missing credentials before starting Terraform', async () => {
    await expect(applyTemplate('blog-access', '')).rejects.toThrow('API key is required');
    expect(execute).not.toHaveBeenCalled();
  });

  it.each(['', 'missing', '../templates/blog-access'])(
    'rejects unknown names including %j',
    async name => {
      await expect(applyTemplate(name, key)).rejects.toThrow('permit env template list');
      expect(execute).not.toHaveBeenCalled();
    },
  );

  it('reports missing Terraform and stops before apply', async () => {
    execute.mockRejectedValue(Object.assign(new Error('not found'), { code: 'ENOENT' }));
    await expect(applyTemplate('blog-access', key)).rejects.toThrow('Install Terraform');
    expect(execute).toHaveBeenCalledOnce();
    expect(existsSync(execute.mock.calls[0][2].cwd)).toBe(false);
  });

  it('redacts errors and removes state on failed apply', async () => {
    execute.mockResolvedValueOnce({}).mockRejectedValueOnce(new Error(`failure ${key}`));
    await expect(applyTemplate('blog-access', key)).rejects.toThrow('failure [redacted]');
    expect(existsSync(execute.mock.calls[1][2].cwd)).toBe(false);
  });
});
