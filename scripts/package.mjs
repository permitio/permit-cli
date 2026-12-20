import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import semver from 'semver';

export function releaseVersion(tag, prerelease) {
  const version = tag.replace(/^v/u, '');
  assert.equal(semver.valid(version), version, 'Expected a semver release tag');
  assert.equal(Boolean(semver.prerelease(version)), prerelease, 'Prerelease and tag disagree');
  return version;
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
  for (const file of paths) {
    assert.ok(
      /^(?:dist\/.+\.(?:js|tf|hcl|html|java|py|go|rb|cs)|package\.json|README\.md|LICENSE)$/u.test(
        file,
      ),
      `Unexpected package file: ${file}`,
    );
  }
  const files = readdirSync('source', { recursive: true, withFileTypes: true });
  for (const file of files.filter(entry => entry.isFile() && !entry.name.endsWith('.d.ts'))) {
    const directory = file.parentPath.replace(/^source/u, 'dist');
    const asset = `${directory}/${file.name.replace(/\.tsx?$/u, '.js')}`;
    assert.ok(paths.has(asset), `Missing package file: ${asset}`);
  }
  assert.ok(paths.has(manifest.bin.permit));
  renameSync(archive.filename, 'cli.tgz');
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) pack();
