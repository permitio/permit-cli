import { execFile, execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { promisify } from 'node:util';

const run = promisify(execFile);
const name = '@permitio/cli';
const registry = 'https://registry.npmjs.org';
const retryWindow = 10 * 60_000;
const retryInterval = 15_000;
const temporary = new Set([
  'E404',
  'ETARGET',
  'E429',
  'E500',
  'E502',
  'E503',
  'E504',
  'EAI_AGAIN',
  'EAI_FAIL',
  'ECONNECTIONTIMEOUT',
  'ECONNREFUSED',
  'ECONNRESET',
  'EIDLETIMEOUT',
  'ENOTFOUND',
  'ERESPONSETIMEOUT',
  'ERR_SOCKET_TIMEOUT',
  'ETIMEDOUT',
  'ETRANSFERTIMEOUT',
]);

/** Check a fresh version list before publishing. An unknown registry state must stop the job. */
export async function alreadyPublished(version, archive, request = fetch) {
  const response = await request(`${registry}/@permitio%2fcli?write=true`, {
    redirect: 'error',
    signal: AbortSignal.timeout(60_000),
  });
  if (response.status !== 200) {
    throw new Error(`Cannot check ${name} versions on npm (HTTP ${response.status}).`);
  }
  const data = await response.json();
  const latest = data?.['dist-tags']?.latest;
  const versions = data?.versions;
  if (data?.name !== name || typeof latest !== 'string' || versions?.[latest]?.version !== latest) {
    throw new Error(`Incomplete registry response for ${name}. Refusing to publish.`);
  }
  if (!Object.hasOwn(versions, version)) return false;
  const expected = `sha512-${createHash('sha512').update(archive).digest('base64')}`;
  if (versions[version]?.dist?.integrity !== expected) {
    throw new Error(`The registry integrity for ${name}@${version} differs from the build.`);
  }
  return true;
}

async function downloadPackage(version, timeout) {
  const directory = await mkdtemp(join(tmpdir(), 'permit-npm-'));
  try {
    // A cache populated by npm publish would not prove that consumers can download the file.
    await run(
      'npm',
      [
        'pack',
        `${name}@${version}`,
        '--prefer-online',
        '--ignore-scripts',
        '--fetch-retries=0',
        '--color=false',
        '--registry',
        registry,
        '--cache',
        join(directory, 'cache'),
      ],
      { cwd: directory, timeout },
    );
    return await readFile(join(directory, `permitio-cli-${version}.tgz`));
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
}

function temporaryReason(error) {
  if (error.killed) return 'download timed out';
  const code =
    /^npm error code (?<code>\S+)$/mu.exec(error.stderr ?? '')?.groups?.code ?? error.code;
  return temporary.has(code) ? code : undefined;
}

/** Retry registry delays, but reject different bytes or a permanent npm error immediately. */
export async function verifyPublished({
  version,
  archive,
  download = downloadPackage,
  now = Date.now,
  wait = sleep,
  log = console.log,
}) {
  const deadline = now() + retryWindow;
  let remaining = retryWindow;
  while (remaining > 0) {
    try {
      const bytes = await download(version, Math.min(60_000, remaining));
      if (!archive.equals(bytes)) {
        throw new Error(`Downloaded ${name}@${version} differs from the tested archive.`);
      }
      log(`Verified ${name}@${version} byte for byte against the tested archive.`);
      return;
    } catch (error) {
      const reason = temporaryReason(error);
      if (!reason) throw error;
      log(`Waiting for npm to serve ${name}@${version} (${reason}).`);
      const delay = Math.min(retryInterval, deadline - now());
      if (delay > 0) await wait(delay);
      remaining = deadline - now();
    }
  }
  throw new Error(
    `npm did not serve ${name}@${version} within 10 minutes. Re-run failed jobs to check again.`,
  );
}

if (import.meta.main) {
  const archive = await readFile('cli.tgz');
  const manifest = JSON.parse(execFileSync('tar', ['-xOzf', 'cli.tgz', 'package/package.json']));
  const { version } = manifest;
  if (
    manifest.name !== name ||
    !/^\d+\.\d+\.\d+(?:-[\w.-]+)?$/u.test(version) ||
    version !== process.env.RELEASE_TAG?.replace(/^v/u, '')
  ) {
    throw new Error('The CLI archive name or version does not match the release.');
  }
  if (process.argv[2] === 'check') {
    console.log(`published=${await alreadyPublished(version, archive)}`);
  } else if (process.argv[2] === 'verify') {
    await verifyPublished({ version, archive });
  } else {
    throw new Error('Expected check or verify.');
  }
}
