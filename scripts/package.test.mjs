import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { parse } from 'yaml';
import { releaseVersion } from './package.mjs';

describe('npm release', () => {
  it.each(['v1.0.0', '1.0.0'])('normalizes %s', tag => {
    expect(releaseVersion(tag, false)).toBe('1.0.0');
  });

  it('allows pre-releases only on the next channel', () => {
    expect(releaseVersion('v1.0.0-rc.1', true)).toBe('1.0.0-rc.1');
    expect(() => releaseVersion('v1.0.0-rc.1', false)).toThrow();
    expect(() => releaseVersion('v1.0.0', true)).toThrow();
  });

  it.each(['', 'v', 'latest', '1.0', 'vv1.0.0', 'v01.2.3', '1.2.3\nextra'])('rejects %j', tag => {
    expect(() => releaseVersion(tag, false)).toThrow();
  });
});

it('requires every PR job in the CI result', () => {
  const workflow = parse(readFileSync('.github/workflows/ci.yml', 'utf8'));
  const { ci, ...jobs } = workflow.jobs;
  expect(ci.name).toBe('CI');
  expect(ci.if).toBe('always()');
  expect(ci.needs.toSorted()).toEqual(Object.keys(jobs).toSorted());
});

const help = (...args) =>
  execFileSync(process.execPath, ['dist/cli.js', ...args, '--help'], {
    encoding: 'utf8',
    env: { ...process.env, PERMIT_REGION: 'us' },
  });

it('loads the compiled commands without a native keychain', () => {
  expect(help('env', 'template', 'apply')).toContain('local Terraform');
  expect(help('env', 'export')).toContain('--file');
  expect(help('env', 'export')).not.toContain('generators');
  expect(help('policy', 'create')).toContain('simple');
}, 15_000);
