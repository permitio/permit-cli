import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { delimiter, join } from 'node:path';
import { describe, expect, it, onTestFinished } from 'vitest';
import { parse } from 'yaml';

const folder = '.github/workflows';
const workflow = file => parse(readFileSync(join(folder, file), 'utf8'));
const expression = code => `\${{ ${code} }}`;

const teamWebhook = 'PERMITIO_RND_SLACK_WEBHOOK_URL';
const failedPush = "always() && github.event_name == 'push' && job.status != 'success'";
const posts = [
  {
    file: 'ci.yml',
    id: 'ci',
    name: 'Report a failed main run',
    message: 'notice',
    webhook: teamWebhook,
    withoutWebhook: 'warn',
    when: failedPush,
  },
  {
    file: 'npm-publish.yml',
    id: 'notify',
    name: 'Post the release to Slack',
    message: 'release',
    webhook: teamWebhook,
    when: 'always()',
  },
  {
    file: 'security.yml',
    id: 'notify',
    name: 'Report weekly security findings',
    message: 'security-scan',
    webhook: 'PERMITIO_SECURITY_ALERTS_SLACK_WEBHOOK_URL',
    when: 'always()',
  },
];
const notPosted = 'Post that the message was not posted';

function jobOf({ file, id }) {
  return workflow(file).jobs[id];
}

function stepOf(post, name = post.name) {
  const step = jobOf(post).steps.find(candidate => candidate.name === name);
  if (!step) throw new Error(`${post.file} has no step "${name}"`);
  return step;
}

function configOf(file) {
  return JSON.parse(stepOf(posts.find(post => post.file === file)).with.config);
}

it('only the posts and their fallbacks read a Slack webhook', () => {
  for (const file of readdirSync(folder)) {
    const post = posts.find(candidate => candidate.file === file);
    const reads = JSON.stringify(workflow(file)).match(/\w*SLACK_WEBHOOK_URL/gu) ?? [];
    expect(reads, file).toEqual(post ? [post.webhook, post.webhook] : []);
  }
});

it('every message goes through the pinned Slack action', () => {
  const users = readdirSync(folder).flatMap(file =>
    Object.values(workflow(file).jobs)
      .flatMap(job => job.steps ?? [])
      .filter(step => /slack/iu.test(step.uses ?? '')),
  );
  expect(users.map(step => step.name)).toEqual(posts.map(post => post.name));
  for (const step of users) {
    expect(step.uses).toMatch(/^permitio\/actions\/slack-notify@[\da-f]{40}$/u);
  }
});

describe.each(posts)('the Slack message of $file', post => {
  it('goes to its channel, and fails the job when Slack refuses it', () => {
    const step = stepOf(post);
    expect(step.id).toBe('post');
    expect(step.if).toBe(post.when);
    expect(step.with['webhook-url']).toBe(expression(`secrets.${post.webhook}`));
    expect(step.with.message).toBe(post.message);
    expect(step.with['if-no-webhook']).toBe(post.withoutWebhook);
    expect(step.with['dry-run']).toBeUndefined();
    expect(step['continue-on-error']).toBeUndefined();
    expect(jobOf(post)['continue-on-error']).toBeUndefined();
    expect(jobOf(post).permissions).toEqual({});
  });

  // The action refuses a placeholder without a value only when the workflow runs.
  it('has a source for every placeholder', () => {
    const { needs, config } = stepOf(post).with;
    const outputs = [jobOf(post).needs]
      .flat()
      .flatMap(id =>
        Object.keys(workflow(post.file).jobs[id].outputs ?? {}).map(
          name => `needs.${id}.outputs.${name}`,
        ),
      );
    const sources = new Set([
      'env.RUNNER_TEMP',
      'github.ref_name',
      'release.version',
      'run.url',
      ...(needs === expression('toJSON(needs)') ? outputs : []),
    ]);
    const placeholders = Array.from(
      config.matchAll(/\{(?<name>[a-z]+(?:\.[\w-]+)+)\}/gu),
      ({ groups }) => groups.name,
    );
    expect(placeholders).not.toEqual([]);
    expect(placeholders.filter(name => !sources.has(name))).toEqual([]);
  });

  it('is replaced by a text when the action did not start', () => {
    const last = jobOf(post).steps.at(-1);
    expect(last.name).toBe(notPosted);
    expect(last.if).toBe(`${post.when} && steps.post.outputs.outcome == ''`);
    expect(last['continue-on-error']).toBeUndefined();
    expect(last.env.WEBHOOK).toBe(expression(`secrets.${post.webhook}`));
    expect(last.run).toBe(stepOf(posts[0], notPosted).run);
    expect(last.run).not.toContain('${{');
  });
});

// Records the file that --config names, the arguments and the payload instead of posting.
const fakeCurl = `#!${process.execPath}
const { readFileSync, writeFileSync } = require('node:fs');
const args = process.argv.slice(2);
const config = readFileSync(args[args.indexOf('--config') + 1], 'utf8');
const payload = JSON.parse(readFileSync(0, 'utf8'));
writeFileSync(process.env.CURL_LOG, JSON.stringify({ args, config, payload }));
process.exitCode = Number(process.env.CURL_EXIT);
`;
const webhook = 'https://hooks.slack.com/services/T000/B000/planted';

// Nothing escapes the text, so these are all the values that it can hold.
const values = {
  'github.repository': 'permitio/permit-cli',
  'github.run_id': '42',
  'github.server_url': 'https://github.com',
  'needs.publish.result': 'failure',
  'needs.scan.result': 'cancelled',
};

function resolve(text) {
  return text.replaceAll(/\$\{\{ (?<code>.+?) \}\}/gu, (_, name) => {
    if (!Object.hasOwn(values, name)) throw new Error(`${name} is not a value for this text`);
    return values[name];
  });
}

function runFallback(post, exit) {
  const cwd = mkdtempSync(join(tmpdir(), 'permit-cli-slack-'));
  onTestFinished(() => rmSync(cwd, { recursive: true }));
  const bin = join(cwd, 'bin');
  mkdirSync(bin);
  writeFileSync(join(bin, 'curl'), fakeCurl, { mode: 0o755 });
  const log = join(cwd, 'curl.json');
  const { env, run } = stepOf(post, notPosted);
  const { status, stdout, stderr } = spawnSync('bash', ['-euo', 'pipefail', '-c', run], {
    encoding: 'utf8',
    env: {
      PATH: bin + delimiter + process.env.PATH,
      CURL_LOG: log,
      CURL_EXIT: String(exit),
      WEBHOOK: webhook,
      TEXT: resolve(env.TEXT),
      RUN: resolve(env.RUN),
    },
  });
  return { status, output: stdout + stderr, ...JSON.parse(readFileSync(log, 'utf8')) };
}

const link = '<https://github.com/permitio/permit-cli/actions/runs/42|View the run>';
it.each([
  ['ci.yml', ':rotating_light: Permit CLI CI failed or was cancelled on main.'],
  [
    'npm-publish.yml',
    ':x: Release alert: the release workflow of permitio/permit-cli could not post its result. ' +
      'The npm publish job ended with failure.',
  ],
  [
    'security.yml',
    ':rotating_light: Security alert: the weekly security scan of permitio/permit-cli could not ' +
      'post its results. The scan job ended with cancelled.',
  ],
])('the fallback of %s posts its text and keeps the webhook out of the arguments', (file, text) => {
  const call = runFallback(
    posts.find(post => post.file === file),
    0,
  );
  expect(call.status).toBe(0);
  expect(call.payload).toEqual({ text: `${text} ${link}` });
  expect(call.config).toBe(`url = "${webhook}"\n`);
  expect(call.args.join(' ')).not.toContain('hooks.slack.com');
});

it('the fallback fails when Slack refuses it, without printing the webhook', () => {
  const { status, output } = runFallback(posts[0], 22);
  expect(status).toBe(22);
  expect(output).not.toContain('hooks.slack.com');
});

describe('the CI result', () => {
  it('alerts on main only, and tells a failed run from a cancelled one', () => {
    expect(workflow('ci.yml').on.push).toEqual({ branches: ['main'] });
    expect(configOf('ci.yml').title).toContain(
      expression("job.status == 'cancelled' && 'was cancelled' || 'failed'"),
    );
  });

  it.each([
    ['success', 0],
    ['failure', 1],
    ['cancelled', 1],
    ['skipped', 1],
  ])('with a job that ended with %s exits %i', (result, status) => {
    const { needs, steps } = workflow('ci.yml').jobs.ci;
    const [gate] = steps;
    expect(gate.env).toEqual({ RESULTS: expression('toJSON(needs)') });
    expect(gate.if).toBeUndefined();
    expect(gate['continue-on-error']).toBeUndefined();
    for (const changed of needs) {
      const results = needs.map(id => [id, { result: id === changed ? result : 'success' }]);
      const gateRun = spawnSync('bash', ['-euo', 'pipefail', '-c', gate.run], {
        env: { PATH: process.env.PATH, RESULTS: JSON.stringify(Object.fromEntries(results)) },
      });
      expect(gateRun.status, changed).toBe(status);
    }
  });
});

const upstream = "github.repository == 'permitio/permit-cli'";
it.each([
  ['npm-publish.yml', upstream, []],
  ['security.yml', `${upstream} && github.ref == 'refs/heads/main'`, ['actions/download-artifact']],
])('the notify job of %s runs whatever came before, without a checkout', (file, guard, before) => {
  const { notify, ...others } = workflow(file).jobs;
  expect([notify.needs].flat()).toEqual(Object.keys(others));
  expect(notify.if).toBe(`always() && ${guard}`);
  expect(notify.steps.map(step => step.uses?.replace(/@.*/u, ''))).toEqual([
    ...before,
    'permitio/actions/slack-notify',
    undefined,
  ]);
  for (const step of notify.steps) expect(step.if, step.name).toMatch(/^always\(\)/u);
  expect(notify.steps.at(-2).with.needs).toBe(expression('toJSON(needs)'));
});

it('the release message names both jobs and the npm tag that the release gets', () => {
  const { on, jobs } = workflow('npm-publish.yml');
  expect(on).toEqual({ release: { types: ['published'] } });
  const config = configOf('npm-publish.yml');
  expect(config.jobs.map(({ job }) => job)).toEqual(['build', 'publish']);
  expect(config['publish-job']).toBe('publish');
  const upload = jobs.publish.steps.find(step => step.run?.includes('npm publish '));
  expect(upload.env.DIST_TAG).toBe(
    expression("github.event.release.prerelease && 'next' || 'latest'"),
  );
  expect(config['when-released']['pre-release']).toContain('`next`');
  expect(config['when-released'].stable).toContain('`latest`');
});

it('the weekly message reports every check and shares only the audit file', () => {
  const { on, jobs } = workflow('security.yml');
  expect(on).toEqual({ schedule: [{ cron: '23 6 * * 1' }], workflow_dispatch: null });
  expect(jobs.scan.if).toBe(`${upstream} && github.ref == 'refs/heads/main'`);
  expect(jobs.scan['continue-on-error']).toBeUndefined();
  expect(jobs.scan.outputs).toEqual({
    findings: expression('steps.history.outputs.findings'),
    history: expression('steps.history.outcome'),
    audit: expression('steps.audit.outcome'),
    queue: expression('steps.queue.outcome'),
    open: expression('steps.queue.outputs.open'),
    oldest: expression('steps.queue.outputs.oldest'),
  });

  const { parts } = configOf('security.yml');
  expect(parts.map(({ type, step, job }) => [type, step ?? job])).toEqual([
    ['report', 'needs.scan.outputs.audit'],
    ['gitleaks', 'needs.scan.outputs.history'],
    ['dependabot-queue', 'needs.scan.outputs.queue'],
    ['job', 'scan'],
  ]);
  const [audit, history, queue] = parts;
  expect(history.count).toBe('{needs.scan.outputs.findings}');
  expect(queue).toMatchObject({
    open: '{needs.scan.outputs.open}',
    'oldest-days': '{needs.scan.outputs.oldest}',
    // Updates that wait too long are a notice, and never an alert of their own.
    overdue: 'notice',
  });

  const uploads = jobs.scan.steps.filter(step => step.uses?.startsWith('actions/upload-artifact@'));
  expect(uploads.map(step => step.with.path)).toEqual([`${expression('runner.temp')}/audit.json`]);
  const [download] = jobs.notify.steps;
  expect(download['continue-on-error']).toBe(true);
  expect(download.with).toEqual({
    name: uploads[0].with.name,
    path: `${expression('runner.temp')}/audit`,
  });
  expect(audit.file).toBe('{env.RUNNER_TEMP}/audit/audit.json');
});
