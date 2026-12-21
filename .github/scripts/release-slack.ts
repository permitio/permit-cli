// The notify job can run even after a rejected tag. It needs only Node and the checked-in scripts.
import type { Env, Io, JobResult, Message, RunContext, SlackPayload } from './slack.ts';
import {
  contextBlock,
  ended,
  escapeMrkdwn,
  header,
  InputError,
  jobResult,
  mrkdwn,
  processIo,
  required,
  runContext,
  runStep,
  section,
} from './slack.ts';

export const SECRET_NAME = 'SLACK_WEBHOOK_URL';
const NPM_PROJECT = 'https://www.npmjs.com/package/@permitio/cli';

export const RELEASE_JOBS = [
  { variable: 'BUILD_RESULT', name: 'Build' },
  { variable: 'PUBLISH_RESULT', name: 'Publish to npm' },
] as const;

interface JobOutcome {
  readonly name: string;
  readonly result: JobResult;
}

interface Release {
  readonly context: RunContext;
  readonly tag: string;
  readonly name: string;
  readonly url: string;
}

interface PublishedRelease extends Release {
  readonly version: string;
  readonly prerelease: boolean;
}

/** Match scripts/package.mjs without installing dependencies in the notification job. */
function releaseVersion(tag: string): string | undefined {
  const version = tag.replace(/^v/u, '');
  if (version.length > 256) return undefined;
  const [core, ...suffix] = version.split('-');
  const numbers = core?.split('.') ?? [];
  if (
    numbers.length !== 3 ||
    !numbers.every(value => /^(?:0|[1-9]\d*)$/u.test(value) && Number.isSafeInteger(Number(value)))
  ) {
    return undefined;
  }
  if (
    suffix.length > 0 &&
    !suffix
      .join('-')
      .split('.')
      .every(part => /^[0-9A-Za-z-]+$/u.test(part) && !/^0\d+$/u.test(part))
  ) {
    return undefined;
  }
  return version;
}

/** Keep the release link on this repository, even for a tag the build rejected. */
function readRelease(env: Env): Release {
  const context = runContext(env);
  const tag = required(env, 'RELEASE_TAG');
  const url = required(env, 'RELEASE_URL');
  const prefix = `${context.repoUrl}/releases/tag/`;
  let linkedTag: string;
  try {
    linkedTag = decodeURIComponent(url.slice(prefix.length));
  } catch {
    throw new InputError('RELEASE_URL has invalid percent encoding.');
  }
  if (!url.startsWith(prefix) || linkedTag !== tag || tag === '.' || tag === '..') {
    throw new InputError('RELEASE_URL must point to RELEASE_TAG in this repository.');
  }
  return {
    context,
    tag,
    name: env['RELEASE_NAME'] ?? '',
    url: `${prefix}${encodeURIComponent(tag)}`,
  };
}

function readPublishedRelease(env: Env): PublishedRelease {
  const release = readRelease(env);
  const version = releaseVersion(release.tag);
  if (!version) {
    throw new InputError('RELEASE_TAG must be a version such as v1.2.3 or 1.2.3-rc.1.');
  }
  const prerelease = version.includes('-');
  if (required(env, 'RELEASE_PRERELEASE') !== String(prerelease)) {
    throw new InputError('RELEASE_PRERELEASE must match the release tag.');
  }
  return { ...release, version, prerelease };
}

function releaseField(release: Release) {
  const name = escapeMrkdwn(release.name, 150) || escapeMrkdwn(release.tag, 150);
  return mrkdwn(`*Release*\n<${release.url}|${name}>`);
}

function buildReleasePayload(release: PublishedRelease): SlackPayload {
  const { version } = release;
  const kind = release.prerelease ? 'pre-release (next)' : 'stable release (latest)';
  const text = `:rocket: Permit CLI ${version} is on npm as a ${kind}.`;
  return {
    text,
    blocks: [
      section(text),
      {
        type: 'section',
        fields: [
          releaseField(release),
          mrkdwn(`*npm*\n<${NPM_PROJECT}/v/${version}|@permitio/cli ${version}>`),
        ],
      },
      contextBlock(release.context),
    ],
    unfurl_links: false,
    unfurl_media: false,
  };
}

/** Publishing can fail at the integrity check after npm accepted the archive. */
function buildFailurePayload(release: Release, jobs: readonly JobOutcome[]): SlackPayload {
  const version = releaseVersion(release.tag) ?? release.tag;
  const reason = jobs
    .filter(job => job.result !== 'success')
    .map(job => `${job.name} ${ended(job.result)}.`)
    .join(' ');
  const lines = jobs.map(job =>
    job.result === 'success'
      ? `:white_check_mark: ${job.name}`
      : `:x: ${job.name} ${ended(job.result)}`,
  );
  return {
    text: `:x: Release failed for Permit CLI ${escapeMrkdwn(version)}. ${reason}`,
    blocks: [
      header(`:x: Release failed for Permit CLI ${version}`),
      {
        type: 'section',
        fields: [releaseField(release), mrkdwn(`*Jobs*\n${lines.join('\n')}`)],
      },
      contextBlock(release.context),
    ],
    unfurl_links: false,
    unfurl_media: false,
  };
}

/** Announce a release only after both the build and the verified npm publish pass. */
export function buildMessage(env: Env): Message {
  const jobs = RELEASE_JOBS.map(job => ({ name: job.name, result: jobResult(env, job.variable) }));
  const success = jobs.every(job => job.result === 'success');
  return {
    secretName: SECRET_NAME,
    notConfigured: 'Set PERMITIO_RND_SLACK_WEBHOOK_URL to post the release outcome.',
    payload: success
      ? buildReleasePayload(readPublishedRelease(env))
      : buildFailurePayload(readRelease(env), jobs),
    what: success ? 'the release announcement' : 'that the release failed',
  };
}

/** Post the release outcome and return the workflow step's exit code. */
export function main(io: Io): Promise<number> {
  return runStep(io, () => Promise.resolve(buildMessage(io.env)));
}

if (import.meta.main) {
  process.exitCode = await main(processIo());
}
