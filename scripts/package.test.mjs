import { execFileSync } from 'node:child_process';
import {
  cpSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve, sep } from 'node:path';
import { describe, expect, it } from 'vitest';
import { parse } from 'yaml';
import { checkPackageFiles, releaseVersion } from './package.mjs';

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

it('rejects stale commands and missing assets in a release archive', () => {
  const paths = new Set(['LICENSE', 'README.md', 'package.json']);
  for (const file of readdirSync('dist', { recursive: true, withFileTypes: true })) {
    if (file.isFile()) paths.add(join(file.parentPath, file.name).replaceAll(sep, '/'));
  }
  checkPackageFiles(paths);
  expect(() => checkPackageFiles([...paths, 'dist/commands/obsolete.js'])).toThrow('obsolete.js');
  expect(() => checkPackageFiles([...paths, 'dist/templates/old.tf'])).toThrow('old.tf');
  paths.delete('dist/lib/env/template/definitions/blog-access.js');
  expect(() => checkPackageFiles(paths)).toThrow('blog-access.js');
});

it('uses the packed CLI metadata when run inside another project', () => {
  const root = mkdtempSync(join(tmpdir(), 'permit-package-'));
  try {
    const build = join(root, 'build');
    const project = join(root, 'consumer');
    const installed = join(project, 'node_modules', '@permitio', 'cli');
    mkdirSync(build);
    mkdirSync(installed, { recursive: true });
    for (const file of ['package.json', 'README.md', 'LICENSE', 'source', 'dist']) {
      cpSync(file, join(build, file), { recursive: true });
    }
    execFileSync(process.execPath, [resolve('scripts/package.mjs')], {
      cwd: build,
      env: {
        PATH: process.env.PATH,
        HOME: root,
        npm_config_offline: 'true',
        npm_config_update_notifier: 'false',
        RELEASE_TAG: 'v1.2.3',
        PRERELEASE: 'false',
      },
    });
    execFileSync('tar', ['-xzf', join(build, 'cli.tgz'), '--strip-components=1'], {
      cwd: installed,
    });
    symlinkSync(resolve('node_modules'), join(installed, 'node_modules'), 'junction');
    const consumer = { name: 'consumer', version: '9.8.7', description: 'Unrelated project' };
    writeFileSync(join(project, 'package.json'), JSON.stringify(consumer));
    const manifest = JSON.parse(readFileSync(join(installed, 'package.json'), 'utf8'));
    expect(manifest.version).toBe('1.2.3');
    const run = flag =>
      execFileSync(process.execPath, [join(installed, manifest.bin.permit), flag], {
        cwd: project,
        encoding: 'utf8',
        env: { PERMIT_REGION: 'us' },
      });

    const output = run('--help').replaceAll(/\s+/gu, ' ');
    expect.soft(output).toContain(manifest.description);
    expect.soft(output).not.toContain(consumer.description);
    expect(run('--version').trim()).toBe(manifest.version);
    expect(run('-v').trim()).toBe(manifest.version);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
}, 15_000);

it('requires every PR job in the CI result', () => {
  const workflow = parse(readFileSync('.github/workflows/ci.yml', 'utf8'));
  const { ci, alert, ...jobs } = workflow.jobs;
  expect(ci.name).toBe('CI');
  expect(ci.if).toBe('always()');
  expect(ci.needs.toSorted()).toEqual(Object.keys(jobs).toSorted());
  // It runs after CI, so CI cannot wait for it.
  expect(alert.needs).toBe('ci');
});

const help = (...args) =>
  execFileSync(process.execPath, ['dist/cli.js', ...args, '--help'], {
    encoding: 'utf8',
    env: { ...process.env, PERMIT_REGION: 'us' },
  });

it('loads the compiled commands without a native keychain', () => {
  expect(help('env', 'template', 'apply')).toContain('Permit API');
  expect(help('env', 'export')).toContain('--file');
  expect(help('env', 'export')).not.toContain('generators');
  expect(help('policy', 'create')).toContain('simple');
}, 15_000);

it('keeps the documented long options when registering commands with Pastel', () => {
  expect(help('pdp', 'check')).toContain('--resource-attributes');
  expect(help('pdp', 'check-url')).toContain('--user-attributes');
  expect(help('api', 'sync', 'user')).toContain('--key');
  expect(help('api', 'create', 'proxy')).toContain('--mapping-rule-method');
  expect(help('env', 'apply', 'trino')).toContain('--create-column-resources');
}, 15_000);
