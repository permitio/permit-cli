// Run with Node to write local Block Kit examples. The tests use the same cases in memory.
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { main as releaseMain } from './release-slack.ts';
import type { PostingJob } from './run-failed-step.ts';
import { runFailedStep } from './run-failed-step.ts';
import { main as securityMain } from './security-slack.ts';
import { posted, recordingIo, RUNNER_ENV, WEBHOOK } from './slack-testing.ts';
import type { Io, SlackPayload } from './slack.ts';

type Environment = Readonly<Record<string, string>>;

interface PreviewCase {
  readonly case: string;
  readonly when: string;
  readonly env?: Environment;
  readonly audit?: string;
  readonly outcome?: 'quiet' | 'refused';
}

interface PreviewMessage {
  readonly message: string;
  readonly job: PostingJob;
  readonly channel: 'security' | 'rnd';
  readonly main: (io: Io, entry: PreviewCase) => Promise<number>;
  readonly env: Environment;
  readonly cases: readonly PreviewCase[];
}

interface Preview {
  readonly message: string;
  readonly case: string;
  readonly channel: PreviewMessage['channel'];
  readonly when: string;
  readonly payload: SlackPayload | null;
  readonly log?: readonly string[];
}

const RELEASES = `${RUNNER_ENV.GITHUB_SERVER_URL}/${RUNNER_ENV.GITHUB_REPOSITORY}/releases/tag`;
const MARKUP = '<!channel> @here *bold* _italic_ ~strike~ `code` <https://evil.example|click>';
const UNSAFE = `${MARKUP}\u202E\n${'&🚀'.repeat(1000)}`;
const CLEAN = { critical: 0, high: 0, moderate: 0, low: 0, info: 0 };

function audit(severity: 'critical' | 'high' | 'moderate', name = 'example', count = 1): string {
  const advisories = Array.from({ length: count }, (_, index) => [
    String(index),
    {
      module_name: `${index + 1}-${name}`,
      severity,
      findings: [{ version: '1.0.0' }],
      patched_versions: '>=1.0.1',
    },
  ]);
  return JSON.stringify({
    metadata: { vulnerabilities: { ...CLEAN, [severity]: count } },
    advisories: Object.fromEntries(advisories),
  });
}

const NO_RESULTS = {
  AUDIT_RESULT: 'skipped',
  GITLEAKS_RESULT: 'skipped',
  GITLEAKS_FINDINGS: '',
  DEPENDABOT_RESULT: 'skipped',
  DEPENDABOT_OPEN: '',
  DEPENDABOT_OLDEST_DAYS: '',
};

export const MESSAGES: readonly PreviewMessage[] = [
  {
    message: 'security',
    job: { file: 'security.yml', job: 'notify' },
    channel: 'security',
    main: (io, entry) =>
      securityMain(io, () =>
        Promise.resolve(entry.audit ?? JSON.stringify({ metadata: { vulnerabilities: CLEAN } })),
      ),
    env: {
      GITHUB_EVENT_NAME: 'schedule',
      SCAN_RESULT: 'success',
      AUDIT_RESULT: 'success',
      AUDIT_REPORT: 'audit.json',
      GITLEAKS_RESULT: 'success',
      GITLEAKS_FINDINGS: '0',
      DEPENDABOT_RESULT: 'success',
      DEPENDABOT_OPEN: '0',
      DEPENDABOT_OLDEST_DAYS: '0',
    },
    cases: [
      {
        case: 'clean',
        when: 'All scans passed without findings, so the weekly job stays quiet.',
        outcome: 'quiet',
      },
      {
        case: 'alert',
        when: 'The dependency audit found a high severity vulnerability.',
        audit: audit('high'),
      },
      {
        case: 'notice',
        when: 'The dependency audit found a moderate severity vulnerability.',
        audit: audit('moderate'),
      },
      {
        case: 'history',
        when: 'Gitleaks found potential matches in the history that need review.',
        env: { GITLEAKS_FINDINGS: '3' },
      },
      {
        case: 'queue',
        when: 'The oldest open Dependabot pull request is over a week old.',
        env: { DEPENDABOT_OPEN: '2', DEPENDABOT_OLDEST_DAYS: '8' },
      },
      {
        case: 'missing-report',
        when: 'The audit passed but its report is unavailable.',
        env: { AUDIT_REPORT: '' },
      },
      {
        case: 'unreadable-report',
        when: 'The registry returned an error in place of the audit results.',
        audit: '{"error":{"code":"E503"}}',
      },
      {
        case: 'audit-failed',
        when: 'The dependency audit failed while the other checks completed.',
        env: { SCAN_RESULT: 'failure', AUDIT_RESULT: 'failure', AUDIT_REPORT: '' },
      },
      {
        case: 'history-failed',
        when: 'The scan of the Git history failed before it could count matches.',
        env: { SCAN_RESULT: 'failure', GITLEAKS_RESULT: 'failure', GITLEAKS_FINDINGS: '' },
      },
      {
        case: 'queue-failed',
        when: 'GitHub could not return the list of open Dependabot pull requests.',
        env: {
          SCAN_RESULT: 'failure',
          DEPENDABOT_RESULT: 'failure',
          DEPENDABOT_OPEN: '',
          DEPENDABOT_OLDEST_DAYS: '',
        },
      },
      {
        case: 'scan-failed',
        when: 'The overall scan job failed after all three checks completed.',
        env: { SCAN_RESULT: 'failure' },
      },
      {
        case: 'cancelled',
        when: 'The scan was cancelled before it could return results.',
        env: { ...NO_RESULTS, SCAN_RESULT: 'cancelled', GITLEAKS_RESULT: 'cancelled' },
      },
      {
        case: 'skipped',
        when: 'The scan job did not run.',
        env: { ...NO_RESULTS, SCAN_RESULT: 'skipped' },
      },
      {
        case: 'post-refused',
        when: 'Slack refused a security alert.',
        audit: audit('critical'),
        outcome: 'refused',
      },
      {
        case: 'worst-case',
        when: 'The audit lists over ten packages with long names containing Slack markup.',
        audit: audit('critical', UNSAFE, 12),
      },
      {
        case: 'fallback',
        when: 'The scan failed and the notification job could not start Node.',
        env: { SCAN_RESULT: 'failure' },
      },
    ],
  },
  {
    message: 'release',
    job: { file: 'npm-publish.yml', job: 'notify' },
    channel: 'rnd',
    main: releaseMain,
    env: {
      GITHUB_EVENT_NAME: 'release',
      GITHUB_REF_NAME: 'v1.2.3',
      BUILD_RESULT: 'success',
      PUBLISH_RESULT: 'success',
      RELEASE_TAG: 'v1.2.3',
      RELEASE_NAME: 'New commands',
      RELEASE_URL: `${RELEASES}/v1.2.3`,
      RELEASE_PRERELEASE: 'false',
    },
    cases: [
      { case: 'released', when: 'The CLI was published to npm as a stable release.' },
      {
        case: 'pre-release',
        when: 'The CLI was published to npm as a release candidate.',
        env: {
          GITHUB_REF_NAME: '1.2.3-rc.1',
          RELEASE_TAG: '1.2.3-rc.1',
          RELEASE_NAME: '',
          RELEASE_URL: `${RELEASES}/1.2.3-rc.1`,
          RELEASE_PRERELEASE: 'true',
        },
      },
      {
        case: 'build-failed',
        when: 'The build failed before the publish job could run.',
        env: { BUILD_RESULT: 'failure', PUBLISH_RESULT: 'skipped' },
      },
      {
        case: 'publish-failed',
        when: 'The npm publish job failed after a successful build.',
        env: { PUBLISH_RESULT: 'failure' },
      },
      {
        case: 'cancelled',
        when: 'The build was cancelled before publishing began.',
        env: { BUILD_RESULT: 'cancelled', PUBLISH_RESULT: 'skipped' },
      },
      {
        case: 'post-refused',
        when: 'Slack refused the release announcement.',
        outcome: 'refused',
      },
      {
        case: 'worst-case',
        when: 'The release has a long name containing Slack markup.',
        env: { RELEASE_NAME: UNSAFE },
      },
      {
        case: 'fallback',
        when: 'The publish job was cancelled and the notification script failed to run.',
        env: { PUBLISH_RESULT: 'cancelled' },
      },
    ],
  },
];

/** Render the real workflow posts using synthetic inputs and an in-memory webhook. */
export async function buildPreviews(): Promise<Preview[]> {
  const previews: Preview[] = [];
  for (const message of MESSAGES) {
    for (const entry of message.cases) {
      const env = { ...RUNNER_ENV, SLACK_WEBHOOK_URL: WEBHOOK, ...message.env, ...entry.env };
      const refused = entry.outcome === 'refused';
      const answers = refused ? [new Response('no_service', { status: 404 })] : undefined;
      const { io, recorded } = recordingIo(env, answers);
      const status =
        entry.case === 'fallback'
          ? await runFailedStep(message.job)(io)
          : await message.main(io, entry);
      const expectedStatus = refused ? 1 : 0;
      const expectedPosts = entry.outcome === 'quiet' ? 0 : 1;
      if (status !== expectedStatus || recorded.calls.length !== expectedPosts) {
        const name = `${message.message}--${entry.case}`;
        const expected = `Expected exit ${expectedStatus} with ${expectedPosts} posts.`;
        const actual = `${name} exited ${status} with ${recorded.calls.length} posts.`;
        throw new Error(`${actual} ${expected} ${recorded.lines.join(' ')}`);
      }
      previews.push({
        message: message.message,
        case: entry.case,
        channel: message.channel,
        when: entry.when,
        payload: posted(recorded)[0] ?? null,
        ...(refused ? { log: recorded.lines } : {}),
      });
    }
  }
  return previews;
}

if (import.meta.main) {
  const previews = await buildPreviews();
  const dir = join(import.meta.dirname, 'slack-previews');
  await mkdir(dir, { recursive: true });
  for (const preview of previews) {
    const name = `${preview.message}--${preview.case}`;
    await writeFile(join(dir, `${name}.json`), `${JSON.stringify(preview, null, 2)}\n`);
    const blocks = JSON.stringify({ blocks: preview.payload?.blocks });
    const link = `https://app.slack.com/block-kit-builder#${encodeURIComponent(blocks)}`;
    console.log(`${name}: ${preview.payload ? link : 'nothing is posted'}`);
  }
}
