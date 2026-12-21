import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';

import { parse } from 'yaml';
import { RUN_FAILED_STEP } from './run-failed-step.ts';

const root = join(import.meta.dirname, '../..');
const workflows = join(root, '.github/workflows');
const upstream = "github.repository == 'permitio/permit-cli'";
const main = `${upstream} && github.ref == 'refs/heads/main'`;
const alerts = expression('secrets.PERMITIO_SECURITY_ALERTS_SLACK_WEBHOOK_URL');
const rnd = expression('secrets.PERMITIO_RND_SLACK_WEBHOOK_URL');

interface Step {
  id?: string;
  name?: string;
  if?: string;
  run?: string;
  uses?: string;
  env?: Record<string, string>;
  with?: Record<string, unknown>;
  'continue-on-error'?: boolean;
}

interface Job {
  if?: string;
  needs?: string | string[];
  steps: Step[];
  outputs?: Record<string, string>;
  'continue-on-error'?: boolean;
}

interface Workflow {
  on: Record<string, unknown>;
  jobs: Record<string, Job>;
}

function expression(body: string): string {
  return `\${{ ${body} }}`;
}

function workflow(file: string): Workflow {
  return parse(readFileSync(join(workflows, file), 'utf8')) as Workflow;
}

function condition(item: Step | Job): string {
  return (item.if ?? '').replaceAll(/^\$\{\{\s*|\s*\}\}$/gu, '');
}

test('Git ignores generated previews through the repository .gitignore', () => {
  const preview = '.github/scripts/slack-previews/security--alert.json';
  const rule = execFileSync(
    'git',
    ['-c', 'core.excludesFile=/dev/null', 'check-ignore', '--verbose', '--no-index', preview],
    { cwd: root, encoding: 'utf8' },
  );
  assert.match(rule, /^\.gitignore:\d+:(?!!)/u);
});

test('no slack-previews directory contains tracked files, even when added by force', () => {
  const tracked = execFileSync('git', ['ls-files', '--', ':(glob)**/slack-previews/**'], {
    cwd: root,
    encoding: 'utf8',
  });
  assert.equal(tracked, '', `Remove tracked Slack previews from the index:\n${tracked}`);
});

test('CI requires the notification type check and the entire script test suite', () => {
  const { ci, notifications } = workflow('ci.yml').jobs;
  assert.ok(ci && notifications);
  assert.ok([ci.needs].flat().includes('notifications'));
  assert.equal(notifications.if, undefined);
  assert.equal(notifications['continue-on-error'], undefined);
  const { steps } = notifications;
  for (const command of [
    'pnpm install --frozen-lockfile --ignore-scripts',
    'pnpm exec tsc -p .github/scripts',
    'node --test .github/scripts/*.test.ts',
  ]) {
    const step = steps.find(item => item.run === command);
    assert.ok(step, command);
    assert.equal(step.if, undefined);
    assert.equal(step['continue-on-error'], undefined);
  }
});

test('failed, skipped or cancelled notification checks block the CI gate', () => {
  const { ci } = workflow('ci.yml').jobs;
  assert.ok(ci && Array.isArray(ci.needs));
  const gate = ci.steps.find(step => step.env?.['RESULTS'] === expression('toJSON(needs)'));
  assert.ok(gate?.run);
  assert.equal(gate.if, undefined);
  assert.equal(ci['continue-on-error'], undefined);
  assert.equal(gate['continue-on-error'], undefined);
  const { needs } = ci;
  const { run } = gate;
  for (const result of ['success', 'failure', 'cancelled', 'skipped']) {
    const jobs = Object.fromEntries(
      needs.map(name => [name, { result: name === 'notifications' ? result : 'success' }]),
    );
    const { status, stderr } = spawnSync('bash', ['-euo', 'pipefail', '-c', run], {
      env: { PATH: process.env['PATH'], RESULTS: JSON.stringify(jobs) },
      encoding: 'utf8',
    });
    assert.equal(status, result === 'success' ? 0 : 1, stderr || result);
  }
});

test('only the two notifications, their fallbacks and the main CI alert read Slack hooks', () => {
  const expected: Record<string, number> = { 'security.yml': 2, 'npm-publish.yml': 2, 'ci.yml': 1 };
  for (const file of readdirSync(workflows).filter(name => /\.ya?ml$/u.test(name))) {
    const document = JSON.stringify(workflow(file));
    assert.doesNotMatch(document, /slackapi\/slack-github-action@/iu, file);
    const reads = document.match(/secrets\s*(?:\.|\[\s*')\s*\w*SLACK_WEBHOOK_URL/giu) ?? [];
    assert.equal(reads.length, expected[file] ?? 0, file);
  }
});

test('the one-line CI notice reports failed or cancelled main pushes only', () => {
  const { on, jobs } = workflow('ci.yml');
  assert.deepEqual(on['push'], { branches: ['main'] });
  const notice = jobs['ci']?.steps.find(step => step.name === 'Report a failed main run');
  assert.ok(notice?.run);
  assert.equal(
    condition(notice),
    "always() && github.event_name == 'push' && job.status != 'success'",
  );
  assert.deepEqual(notice.env, { WEBHOOK: rnd });
  assert.equal(notice['continue-on-error'], undefined);
  assert.match(notice.run, /::notice/u);
  assert.match(notice.run, /curl\s+--fail(?:-with-body)?\s/u);
  assert.doesNotMatch(notice.run, /\$\{\{|GITHUB_(?:REF|HEAD_REF|EVENT_PATH)/u);
});

const security = workflow('security.yml');
const release = workflow('npm-publish.yml');
for (const { file, source, guard, script, webhook, result } of [
  {
    file: 'security.yml',
    source: security,
    guard: main,
    script: 'security',
    webhook: alerts,
    result: 'scan',
  },
  {
    file: 'npm-publish.yml',
    source: release,
    guard: upstream,
    script: 'release',
    webhook: rnd,
    result: 'publish',
  },
]) {
  test(`${file} notifies after failures and cancellation, even without checkout`, () => {
    const { notify, ...dependencies } = source.jobs;
    assert.ok(notify);
    assert.deepEqual([notify.needs].flat().toSorted(), Object.keys(dependencies).toSorted());
    assert.equal(condition(notify), `always() && ${guard}`);
    assert.equal(notify['continue-on-error'], undefined);

    for (const step of notify.steps.slice(0, -1)) {
      assert.equal(condition(step), 'always()', step.name ?? step.uses);
    }
    const post = notify.steps.at(-2);
    const fallback = notify.steps.at(-1);
    assert.ok(post && fallback?.run);
    assert.equal(post.id, 'post');
    assert.equal(post.run, `node .github/scripts/${script}-slack.ts`);
    assert.equal(post['continue-on-error'], undefined);
    assert.equal(post.env?.['SLACK_WEBHOOK_URL'], webhook);
    assert.equal(fallback.name, RUN_FAILED_STEP);
    assert.equal(condition(fallback), "always() && steps.post.outcome != 'success'");
    assert.equal(fallback['continue-on-error'], undefined);
    assert.equal(fallback.env?.['WEBHOOK'], webhook);
    assert.equal(fallback.env?.['SECRET_NAME'], 'SLACK_WEBHOOK_URL');
    assert.equal(fallback.env?.['RESULT'], expression(`needs.${result}.result`));
    assert.equal(fallback.run, security.jobs['notify']?.steps.at(-1)?.run);
    assert.doesNotMatch(fallback.run, /\.github\/|\$\{\{/u);
  });
}

test('the weekly scan shares the audit file and counts without uploading history', () => {
  const { scan, notify } = security.jobs;
  assert.ok(scan && notify);
  assert.equal(condition(scan), main);
  assert.equal(scan['continue-on-error'], undefined);
  assert.deepEqual(scan.outputs, {
    findings: expression('steps.history.outputs.findings'),
    history: expression('steps.history.outcome'),
    audit: expression('steps.audit.outcome'),
    queue: expression('steps.queue.outcome'),
    open: expression('steps.queue.outputs.open'),
    oldest: expression('steps.queue.outputs.oldest'),
  });
  assert.ok('workflow_dispatch' in security.on);
  assert.deepEqual(security.on['schedule'], [{ cron: '23 6 * * 1' }]);
  const uploads = scan.steps.filter(step => step.uses?.startsWith('actions/upload-artifact@'));
  assert.deepEqual(
    uploads.map(step => step.with?.['path']),
    [`${expression('runner.temp')}/audit.json`],
  );
  const download = notify.steps.find(step => step.uses?.startsWith('actions/download-artifact@'));
  assert.ok(download?.with);
  assert.equal(download['continue-on-error'], true);
  assert.equal(download.with['name'], 'dependency-audit');
  assert.equal(download.with['name'], uploads[0]?.with?.['name']);
  assert.deepEqual(notify.steps.at(-2)?.env, {
    SLACK_WEBHOOK_URL: alerts,
    SCAN_RESULT: expression('needs.scan.result'),
    AUDIT_REPORT: `${download.with['path']}/audit.json`,
    AUDIT_RESULT: expression("needs.scan.outputs.audit || 'skipped'"),
    GITLEAKS_RESULT: expression("needs.scan.outputs.history || 'skipped'"),
    GITLEAKS_FINDINGS: expression('needs.scan.outputs.findings'),
    DEPENDABOT_RESULT: expression("needs.scan.outputs.queue || 'skipped'"),
    DEPENDABOT_OPEN: expression('needs.scan.outputs.open'),
    DEPENDABOT_OLDEST_DAYS: expression('needs.scan.outputs.oldest'),
  });
});

test('release notifications run trusted scripts even when the release tag was rejected', () => {
  assert.deepEqual(release.on, { release: { types: ['published'] } });
  const { notify } = release.jobs;
  assert.ok(notify);
  const checkout = notify.steps.find(step => step.uses?.startsWith('actions/checkout@'));
  assert.equal(checkout?.with?.['ref'], 'refs/heads/main');
  assert.equal(checkout?.with?.['persist-credentials'], false);
  assert.deepEqual(notify.steps.at(-2)?.env, {
    SLACK_WEBHOOK_URL: rnd,
    BUILD_RESULT: expression('needs.build.result'),
    PUBLISH_RESULT: expression('needs.publish.result'),
    RELEASE_TAG: expression('github.event.release.tag_name'),
    RELEASE_NAME: expression('github.event.release.name'),
    RELEASE_URL: expression('github.event.release.html_url'),
    RELEASE_PRERELEASE: expression('github.event.release.prerelease'),
  });
});
