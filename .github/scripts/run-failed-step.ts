// Tests and previews run the workflow's Bash fallback with a stand-in curl.
// Only the explicit runner variables below reach the child process.
import { execFile } from 'node:child_process';
import { mkdir, mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { promisify } from 'node:util';

import { parse } from 'yaml';
import type { Io } from './slack.ts';

const run = promisify(execFile);

const WORKFLOWS = join(import.meta.dirname, '..', 'workflows');
export const RUN_FAILED_STEP = 'Post that the run failed';

/**
 * Each expression the step's env uses, and the variable that holds its value: the one the
 * job's Slack script reads for the same value, or the runner's.
 */
const EXPRESSIONS: Readonly<Record<string, string>> = {
  'github.repository': 'GITHUB_REPOSITORY',
  'github.ref_name': 'GITHUB_REF_NAME',
  'github.event.release.tag_name': 'RELEASE_TAG',
  'needs.scan.result': 'SCAN_RESULT',
  'needs.publish.result': 'PUBLISH_RESULT',
  'secrets.PERMITIO_RND_SLACK_WEBHOOK_URL': 'SLACK_WEBHOOK_URL',
  'secrets.PERMITIO_SECURITY_ALERTS_SLACK_WEBHOOK_URL': 'SLACK_WEBHOOK_URL',
};

// What the step reads from the runner, beside its own env.
const RUNNER_VARIABLES = [
  'GITHUB_SERVER_URL',
  'GITHUB_REPOSITORY',
  'GITHUB_RUN_ID',
  'GITHUB_EVENT_NAME',
] as const;

// Simulate the HTTP status and process exit independently, as curl --fail accepts redirects.
const FAKE_CURL = `#!/usr/bin/env bash
set -euo pipefail
previous=""
for arg in "$@"; do
  if [[ \${previous} == --data-binary ]]; then
    cp "\${arg#@}" "\${CAPTURE_DIR}/payload.json"
  elif [[ \${previous} == --write-out && \${arg} == '%{http_code}' ]]; then
    printf '%s' "\${CURL_STATUS}"
  fi
  previous=\${arg}
done
printf '%s' "\${previous}" >"\${CAPTURE_DIR}/url"
exit "\${CURL_EXIT:-0}"
`;

/** A job that posts to Slack: its workflow's file in .github/workflows, and its id. */
export interface PostingJob {
  readonly file: string;
  readonly job: string;
}

/** What {@link jobsWithStep} reads of a workflow's step. */
export interface WorkflowStep {
  readonly name?: string;
  readonly run?: string;
  readonly env?: Readonly<Record<string, string>>;
}

type Jobs = Record<string, { steps?: readonly WorkflowStep[] }>;

async function readJobs(file: string): Promise<Jobs> {
  const document = await readFile(join(WORKFLOWS, file), 'utf8');
  const { jobs } = parse(document) as { jobs: Jobs };
  return jobs;
}

/** Each job of the workflows that has a step that `matches`. */
export async function jobsWithStep(
  matches: (step: WorkflowStep) => boolean,
): Promise<PostingJob[]> {
  const found: PostingJob[] = [];
  const files = await readdir(WORKFLOWS);
  for (const file of files.filter(name => /\.ya?ml$/u.test(name))) {
    const jobs = await readJobs(file);
    for (const [job, { steps }] of Object.entries(jobs)) {
      if (steps?.some(step => matches(step)) === true) {
        found.push({ file, job });
      }
    }
  }
  return found;
}

async function readStep({ file, job }: PostingJob) {
  const jobs = await readJobs(file);
  const step = jobs[job]?.steps?.find(entry => entry.name === RUN_FAILED_STEP);
  if (!step?.run || !step.env) {
    throw new Error(`${file} has no runnable step named "${RUN_FAILED_STEP}" in job ${job}.`);
  }
  return { run: step.run, env: step.env };
}

/**
 * `value` with each `${{ expression }}` in it as GitHub fills it in, from the variable
 * {@link EXPRESSIONS} lists for it in `env`. Throws on an expression it does not list.
 */
export function fillExpressions(value: string, env: Io['env'], workflowFile: string): string {
  return value.replaceAll(
    /\$\{\{\s*(?<expression>[^{}]+?)\s*\}\}/gu,
    (_match, expression: string) => {
      const variable = EXPRESSIONS[expression];
      if (!Object.hasOwn(EXPRESSIONS, expression) || variable === undefined) {
        throw new Error(
          `${workflowFile}: "${RUN_FAILED_STEP}" uses \${{ ${expression} }}, which ` +
            'run-failed-step.ts does not fill in; add it to EXPRESSIONS.',
        );
      }
      return env[variable] ?? '';
    },
  );
}

interface BashRun {
  readonly code: number;
  readonly stdout: string;
  readonly stderr: string;
}

/** What a bash run that exited non-zero left; rethrows when bash did not run at all. */
function failedRun(error: unknown): BashRun {
  if (typeof error === 'object' && error !== null && 'code' in error) {
    const { code } = error;
    const stdout = 'stdout' in error ? error.stdout : '';
    const stderr = 'stderr' in error ? error.stderr : '';
    if (typeof code === 'number' && typeof stdout === 'string' && typeof stderr === 'string') {
      return { code, stdout, stderr };
    }
  }
  throw error;
}

/** The file's text, or null when there is no such file. */
async function readIfThere(path: string): Promise<string | null> {
  try {
    return await readFile(path, 'utf8');
  } catch (error) {
    if (error instanceof Error && 'code' in error && error.code === 'ENOENT') {
      return null;
    }
    throw error;
  }
}

/**
 * A main(io) that runs the "Post that the run failed" step of `posting`, a job that posts to
 * Slack. It logs each line the step prints, posts what the step's curl was given through
 * `io.fetch`, and returns the step's exit code. The stand-in curl takes every post, so a
 * Slack that refuses one is an error here rather than a step that fails.
 */
export function runFailedStep(posting: PostingJob): (io: Io) => Promise<number> {
  const workflowFile = posting.file;
  return async io => {
    const step = await readStep(posting);
    const dir = await mkdtemp(join(tmpdir(), 'run-failed-step-'));
    try {
      const bin = join(dir, 'bin');
      await mkdir(bin);
      await writeFile(join(bin, 'curl'), FAKE_CURL, { mode: 0o755 });
      const script = join(dir, 'step.sh');
      await writeFile(script, step.run);
      const env: Record<string, string> = {
        PATH: `${bin}:${process.env['PATH'] ?? ''}`,
        RUNNER_TEMP: dir,
        CAPTURE_DIR: dir,
        CURL_EXIT: io.env['CURL_EXIT'] ?? '0',
        CURL_STATUS: io.env['CURL_STATUS'] ?? '200',
      };
      for (const name of RUNNER_VARIABLES) {
        env[name] = io.env[name] ?? '';
      }
      for (const [name, value] of Object.entries(step.env)) {
        env[name] = fillExpressions(value, io.env, workflowFile);
      }
      let result: BashRun;
      try {
        const bash = ['--noprofile', '--norc', '-euo', 'pipefail', script];
        result = { code: 0, ...(await run('bash', bash, { env, cwd: dir })) };
      } catch (error) {
        result = failedRun(error);
      }
      for (const line of `${result.stdout}${result.stderr}`.split('\n')) {
        if (line !== '') {
          io.log(line);
        }
      }
      const body = await readIfThere(join(dir, 'payload.json'));
      if (body !== null) {
        const url = new URL(await readFile(join(dir, 'url'), 'utf8'));
        const answer = await io.fetch(url, { method: 'POST', body });
        if (!answer.ok) {
          throw new Error(
            `Slack answered ${answer.status}, but the stand-in curl of ${workflowFile}'s ` +
              `"${RUN_FAILED_STEP}" takes every post, so the step cannot show it.`,
          );
        }
      }
      return result.code;
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  };
}
