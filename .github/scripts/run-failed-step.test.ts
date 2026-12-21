// Exercise the real Bash fallbacks from both workflows with locally captured requests.
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { fillExpressions, runFailedStep } from './run-failed-step.ts';
import type { PostingJob } from './run-failed-step.ts';
import { posted, recordingIo, RUNNER_ENV, WEBHOOK } from './slack-testing.ts';
import { ended, JOB_RESULTS, parseWebhookUrl, TRUNCATED, validatePayload } from './slack.ts';
import type { SlackPayload } from './slack.ts';

const JOBS = [
  {
    file: 'security.yml',
    job: 'notify',
    event: 'schedule',
    value: 'GITHUB_REF_NAME',
    result: 'SCAN_RESULT',
    subject: 'The security scan',
    heading: ':rotating_light: Security alert',
  },
  {
    file: 'npm-publish.yml',
    job: 'notify',
    event: 'release',
    value: 'RELEASE_TAG',
    result: 'PUBLISH_RESULT',
    subject: 'The npm publish job',
    heading: ':x: Release alert',
  },
] as const;

const BASE_ENV = {
  ...RUNNER_ENV,
  RELEASE_TAG: 'v4.1.0',
  PUBLISH_RESULT: 'failure',
  SCAN_RESULT: 'failure',
};

const SPECIAL =
  '<!channel> @here & *bold* _it_ ~s~ `code` <https://example.org|click> ' +
  '\u202Ertl\u200B 🚀\nnext line\ttab\u0007';

async function runStep(posting: PostingJob, env: Readonly<Record<string, string>>) {
  const { io, recorded } = recordingIo({ ...BASE_ENV, ...env });
  const status = await runFailedStep(posting)(io);
  return {
    status,
    payloads: posted(recorded),
    urls: recorded.calls.map(call => call.url),
    lines: recorded.lines,
  };
}

function sectionText(payloads: readonly SlackPayload[]): string {
  assert.equal(payloads.length, 1);
  const [payload] = payloads;
  assert.ok(payload);
  assert.deepEqual(validatePayload(payload), payload);
  const [, section] = payload.blocks;
  assert.ok(section?.type === 'section' && 'text' in section);
  assert.equal(section.text.verbatim, true);
  return section.text.text;
}

for (const job of JOBS) {
  const env = { SLACK_WEBHOOK_URL: WEBHOOK, GITHUB_EVENT_NAME: job.event };
  describe(`${job.file} fallback`, () => {
    it('posts the workflow context and run link to the expected webhook', async () => {
      const { status, payloads, urls, lines } = await runStep(job, {
        ...env,
        SLACK_WEBHOOK_URL: `  ${WEBHOOK}\n`,
      });

      assert.equal(status, 0, lines.join('\n'));
      assert.deepEqual(lines, ['Posted that the run failed to Slack.']);
      assert.deepEqual(urls, [WEBHOOK]);
      assert.ok(sectionText(payloads).includes(BASE_ENV[job.value]));
      const [payload] = payloads;
      assert.ok(payload && payload.text.startsWith(job.heading));
      const [header, , context] = payload.blocks;
      assert.ok(header?.type === 'header');
      assert.equal(header.text.text, payload.text);
      assert.deepEqual(context, {
        type: 'context',
        elements: [
          {
            type: 'mrkdwn',
            verbatim: true,
            text: '<https://github.com/permitio/permit-cli/actions/runs/42|View the run>',
          },
        ],
      });
    });

    for (const result of [...JOB_RESULTS, ''] as const) {
      it(`describes a ${result || 'missing'} result in words`, async () => {
        const { status, payloads, lines } = await runStep(job, { ...env, [job.result]: result });
        assert.equal(status, 0, lines.join('\n'));
        const outcome = result === '' ? 'has no result' : ended(result);
        const detail = sectionText(payloads);
        assert.ok(detail.endsWith(`${job.subject} ${outcome}.`), detail);
      });
    }

    for (const [name, value] of [
      ['control characters', SPECIAL],
      ['long mixed text', SPECIAL.repeat(80)],
      ['ampersands', '&'.repeat(3000)],
      ['emoji', '🚀'.repeat(3000)],
      ['angle brackets', `release-${'<'.repeat(3000)}`],
    ] as const) {
      it(`keeps ${name} inert and within Slack's limits`, async () => {
        const { status, payloads, lines } = await runStep(job, { ...env, [job.value]: value });
        assert.equal(status, 0, lines.join('\n'));
        const detail = sectionText(payloads);
        assert.ok(detail.endsWith(`${job.subject} failed.`));
        assert.ok(!detail.includes(TRUNCATED));
        assert.doesNotMatch(detail, /[\p{Cc}\u202E<>*`_~]|[^@]\u200B/u);
        if (value.startsWith(SPECIAL)) {
          assert.ok(detail.includes('&lt;!channel&gt; @\u200Bhere &amp; ∗bold∗'));
        }
      });
    }

    it('fails without a webhook upstream', async () => {
      const { status, payloads, lines } = await runStep(job, { GITHUB_EVENT_NAME: job.event });
      assert.equal(status, 1);
      assert.deepEqual(payloads, []);
      assert.match(lines[0] ?? '', /^::error title=Slack not configured::SLACK_WEBHOOK_URL/u);
    });

    for (const [where, runner] of [
      ['a fork', { GITHUB_REPOSITORY: 'someone/permit-cli' }],
      ['a pull request', { GITHUB_EVENT_NAME: 'pull_request' }],
    ] as const) {
      it(`skips a missing webhook with a notice on ${where}`, async () => {
        const { status, payloads, lines } = await runStep(job, runner);
        assert.equal(status, 0);
        assert.deepEqual(payloads, []);
        assert.match(lines[0] ?? '', /^::notice title=Slack not configured::/u);
      });
    }

    for (const webhook of [
      'https://elsewhere.example/services/T000/B000/planted',
      'https://hooks.slack.com/services/',
      `${WEBHOOK}?query`,
      `${WEBHOOK}#fragment`,
    ]) {
      it(`refuses ${webhook} without printing the secret`, async () => {
        assert.equal(parseWebhookUrl(webhook), null);
        const { status, payloads, lines } = await runStep(job, {
          ...env,
          SLACK_WEBHOOK_URL: webhook,
        });
        assert.equal(status, 1);
        assert.deepEqual(payloads, []);
        assert.match(lines[0] ?? '', /^::error title=Slack post failed::/u);
        assert.doesNotMatch(lines.join('\n'), /planted|elsewhere\.example/u);
      });
    }

    for (const [reason, response] of [
      ['a refusal', { CURL_EXIT: '22' }],
      ['a redirect', { CURL_STATUS: '302' }],
    ] as const) {
      it(`fails without printing the secret on ${reason}`, async () => {
        const { status, lines, urls } = await runStep(job, { ...env, ...response });
        assert.equal(status, 1);
        assert.deepEqual(urls, [WEBHOOK]);
        assert.match(lines[0] ?? '', /^::error title=Slack post failed::Slack did not take/u);
        assert.ok(!lines.join('\n').includes(WEBHOOK));
      });
    }
  });
}

describe('workflow replay', () => {
  it('reports a simulated rejection if the shell stub was set to succeed', async () => {
    const { io } = recordingIo({ ...BASE_ENV, SLACK_WEBHOOK_URL: WEBHOOK }, [
      new Response('invalid_blocks', { status: 400 }),
    ]);
    await assert.rejects(runFailedStep(JOBS[0])(io), /Slack answered 400/u);
  });

  it('rejects a job without a fallback', async () => {
    const { io } = recordingIo(BASE_ENV);
    await assert.rejects(
      runFailedStep({ file: 'ci.yml', job: 'ci' })(io),
      /ci\.yml has no runnable step named "Post that the run failed" in job ci/u,
    );
  });

  it('names the workflow and unsupported expression', () => {
    assert.throws(
      () => fillExpressions(`\${{ github.actor }}`, {}, 'x.yml'),
      /x\.yml: "Post that the run failed" uses \$\{\{ github\.actor \}\}/u,
    );
  });
});
