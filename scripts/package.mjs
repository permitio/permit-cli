import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { join, sep } from 'node:path';
import { pathToFileURL } from 'node:url';
import semver from 'semver';

export function releaseVersion(tag, prerelease) {
  const version = tag.replace(/^v/u, '');
  assert.equal(semver.valid(version), version, 'Expected a semver release tag');
  assert.equal(Boolean(semver.prerelease(version)), prerelease, 'Prerelease and tag disagree');
  return version;
}

/** Check the complete archive against the source tree, including commands discovered on disk. */
export function checkPackageFiles(paths) {
  const expected = new Set(['LICENSE', 'README.md', 'package.json']);
  const files = readdirSync('source', { recursive: true, withFileTypes: true });
  for (const file of files.filter(entry => entry.isFile() && !entry.name.endsWith('.d.ts'))) {
    const directory = file.parentPath.replace(/^source/u, 'dist');
    const output = join(directory, file.name.replace(/\.tsx?$/u, '.js')).replaceAll(sep, '/');
    assert.match(
      output,
      /\.(?:js|hcl|html|java|py|go|rb|php|cs|cpp|erl)$/u,
      'Unexpected source asset',
    );
    expected.add(output);
  }
  for (const file of paths) {
    assert.ok(expected.delete(file), `Unexpected package file: ${file}`);
  }
  assert.equal(expected.size, 0, `Missing package files: ${[...expected].join(', ')}`);
}

function pack() {
  const manifest = JSON.parse(readFileSync('package.json', 'utf8'));
  if (process.env.RELEASE_TAG !== undefined) {
    manifest.version = releaseVersion(process.env.RELEASE_TAG, process.env.PRERELEASE === 'true');
    writeFileSync('package.json', `${JSON.stringify(manifest, null, 2)}\n`);
  }

  const output = execFileSync('npm', ['pack', '--ignore-scripts', '--json'], { encoding: 'utf8' });
  const [archive] = JSON.parse(output);
  assert.equal(archive.name, '@permitio/cli');
  assert.equal(archive.version, manifest.version);
  const paths = new Set(archive.files.map(file => file.path));
  checkPackageFiles(paths);
  assert.ok(paths.has(manifest.bin.permit));
  renameSync(archive.filename, 'cli.tgz');
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) pack();
