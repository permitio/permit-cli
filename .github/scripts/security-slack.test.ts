import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { buildMessage, main } from './security-slack.ts';
import { posted, recordingIo, RUNNER_ENV, WEBHOOK } from './slack-testing.ts';
import { validatePayload } from './slack.ts';

const ENV = {
  ...RUNNER_ENV,
  GITHUB_EVENT_NAME: 'schedule',
  SCAN_RESULT: 'success',
  AUDIT_RESULT: 'success',
  AUDIT_REPORT: 'audit.json',
  GITLEAKS_RESULT: 'success',
  GITLEAKS_FINDINGS: '0',
  DEPENDABOT_RESULT: 'success',
  DEPENDABOT_OPEN: '0',
  DEPENDABOT_OLDEST_DAYS: '0',
  SLACK_WEBHOOK_URL: WEBHOOK,
};
const CLEAN = { critical: 0, high: 0, moderate: 0, low: 0, info: 0 };
const REPORT = { metadata: { vulnerabilities: CLEAN } };

async function message(changes: Partial<typeof ENV> = {}, report: unknown = REPORT) {
  const result = await buildMessage({ ...ENV, ...changes }, () =>
    Promise.resolve(JSON.stringify(report)),
  );
  assert.ok('payload' in result);
  assert.deepEqual(validatePayload(result.payload), result.payload);
  return result.payload;
}

describe('weekly security results', () => {
  for (const [open, age] of [
    ['0', '0'],
    ['2', '7'],
  ] as const) {
    it(`stays quiet with ${open} pull requests aged ${age} days`, async () => {
      const { io, recorded } = recordingIo({
        ...ENV,
        DEPENDABOT_OPEN: open,
        DEPENDABOT_OLDEST_DAYS: age,
        SLACK_WEBHOOK_URL: '',
      });
      assert.equal(await main(io, () => Promise.resolve(JSON.stringify(REPORT))), 0);
      assert.equal(recorded.calls.length, 0);
      assert.match(recorded.lines.join(' '), /nothing is posted/u);
    });
  }

  it('notifies once the oldest Dependabot pull request reaches eight days', async () => {
    const payload = await message({ DEPENDABOT_OPEN: '1', DEPENDABOT_OLDEST_DAYS: '8' });
    assert.match(payload.text, /^:information_source: Security notice/u);
    assert.match(payload.text, /1 open pull request.*8 days/u);
  });

  for (const level of ['critical', 'high', 'moderate', 'low', 'info']) {
    it(`reports ${level} findings`, async () => {
      const payload = await message(
        {},
        {
          metadata: { vulnerabilities: { ...CLEAN, [level]: 1 } },
        },
      );
      const urgent = level === 'critical' || level === 'high';
      assert.equal(payload.blocks[0]?.type, urgent ? 'header' : 'section');
      assert.match(payload.text, urgent ? /^:rotating_light: Security alert/u : /Security notice/u);
      assert.match(payload.text, new RegExp(`1 ${level}`, 'u'));
    });
  }
});

describe('weekly security message delivery', () => {
  it('sends only the unverified history count and links to the run', async () => {
    const { io, recorded } = recordingIo({
      ...ENV,
      GITLEAKS_FINDINGS: '1',
      GITLEAKS_REPORT: 'fixture-secret',
      DEPENDABOT_OPEN: '4',
    });
    assert.equal(
      await main(io, path => {
        assert.equal(path, ENV.AUDIT_REPORT);
        return Promise.resolve(JSON.stringify(REPORT));
      }),
      0,
    );
    assert.equal(recorded.calls.length, 1);
    assert.equal(recorded.calls[0]?.url, WEBHOOK);
    const [payload] = posted(recorded);
    assert.ok(payload);
    assert.match(payload.text, /^:information_source: Security notice.*1 unverified match/u);
    const messageText = JSON.stringify(payload);
    assert.ok(messageText.includes('4 open pull requests, the oldest less than a day old'));
    assert.ok(
      messageText.includes('<https://github.com/permitio/permit-cli/actions/runs/42|View the run>'),
    );
    assert.ok(!messageText.includes('fixture-secret'));
    assert.deepEqual(recorded.lines, ['Posted the weekly security notice to Slack.']);
  });

  it('fails the post on a refused alert without logging the webhook', async () => {
    const { io, recorded } = recordingIo({ ...ENV, SCAN_RESULT: 'failure' }, [
      new Response('invalid_blocks', { status: 400 }),
    ]);
    assert.equal(await main(io, () => Promise.resolve(JSON.stringify(REPORT))), 1);
    assert.match(recorded.lines.join(' '), /Slack post failed/u);
    assert.ok(!recorded.lines.join(' ').includes(WEBHOOK));
  });

  it('fails when the upstream webhook is missing', async () => {
    const { io, recorded } = recordingIo({
      ...ENV,
      AUDIT_RESULT: 'skipped',
      SLACK_WEBHOOK_URL: '',
    });
    assert.equal(await main(io), 1);
    assert.equal(recorded.calls.length, 0);
    assert.match(recorded.lines.join(' '), /PERMITIO_SECURITY_ALERTS_SLACK_WEBHOOK_URL/u);
  });
});

describe('weekly scan failures', () => {
  for (const [result, ending] of [
    ['failure', 'failed'],
    ['skipped', 'did not run'],
    ['cancelled', 'was cancelled'],
  ] as const) {
    for (const variable of [
      'SCAN_RESULT',
      'AUDIT_RESULT',
      'GITLEAKS_RESULT',
      'DEPENDABOT_RESULT',
    ]) {
      it(`alerts when ${variable} is ${result}, even with other checks passing`, async () => {
        const payload = await message({ [variable]: result });
        assert.match(payload.text, /^:rotating_light: Security alert/u);
        const blocks = JSON.stringify(payload.blocks);
        assert.ok(blocks.includes(ending));
        if (variable === 'SCAN_RESULT') {
          assert.ok(payload.text.includes(`The scan job ${ending}.`));
        } else {
          assert.ok(blocks.includes(':x:'));
        }
      });
    }
  }

  it('labels a fully cancelled run as failed even if the queue was counted', async () => {
    const payload = await message({
      SCAN_RESULT: 'cancelled',
      AUDIT_RESULT: 'cancelled',
      GITLEAKS_RESULT: 'skipped',
      DEPENDABOT_OPEN: '3',
      DEPENDABOT_OLDEST_DAYS: '9',
    });
    const [first] = payload.blocks;
    assert.ok(first?.type === 'header');
    assert.match(first.text.text, /the weekly security scan failed/u);
    assert.match(payload.text, /was cancelled.*did not run.*9 days/u);
  });

  for (const changes of [
    { GITLEAKS_FINDINGS: '' },
    { DEPENDABOT_OPEN: '' },
    { DEPENDABOT_OLDEST_DAYS: '' },
    { DEPENDABOT_OPEN: '0', DEPENDABOT_OLDEST_DAYS: '4' },
    { AUDIT_REPORT: '' },
  ]) {
    it(`alerts on missing or inconsistent outputs ${JSON.stringify(changes)}`, async () => {
      const payload = await message(changes);
      assert.match(payload.text, /^:rotating_light: Security alert/u);
      assert.ok(JSON.stringify(payload.blocks).includes(':x:'));
    });
  }

  for (const changes of [
    { SCAN_RESULT: '' },
    { AUDIT_RESULT: 'unknown' },
    { GITLEAKS_RESULT: 'neutral' },
    { DEPENDABOT_RESULT: 'pending' },
    { GITLEAKS_FINDINGS: '-2' },
    { DEPENDABOT_OPEN: '1.5' },
    { DEPENDABOT_OLDEST_DAYS: '9007199254740992' },
  ]) {
    it(`fails the step on invalid input ${JSON.stringify(changes)}`, async () => {
      const { io, recorded } = recordingIo({ ...ENV, ...changes });
      assert.equal(await main(io, () => Promise.resolve(JSON.stringify(REPORT))), 2);
      assert.equal(recorded.calls.length, 0);
      assert.match(recorded.lines.join(' '), /Slack message not built/u);
    });
  }
});

const ADVISORY = {
  module_name: 'demo-module',
  severity: 'moderate',
  findings: [{ version: '1.0.1' }],
  patched_versions: '>=1.0.2',
};
const MODERATE = { metadata: { vulnerabilities: { ...CLEAN, moderate: 1 } } };

describe('pnpm audit reports', () => {
  for (const [reason, read] of [
    ['missing', () => Promise.reject(Object.assign(new Error('private'), { code: 'ENOENT' }))],
    ['could not be read', () => Promise.reject(new Error('private'))],
    ['not valid JSON', () => Promise.resolve('{"private"')],
  ] as const) {
    it(`alerts when the dependency report is ${reason}`, async () => {
      const result = await buildMessage(ENV, read);
      assert.ok('payload' in result);
      assert.match(result.payload.text, /^:rotating_light: Security alert/u);
      assert.ok(result.payload.text.includes(reason));
      assert.ok(!JSON.stringify(result.payload).includes('private'));
    });
  }

  for (const [problem, report] of [
    ['API error', { ...REPORT, error: { message: 'private' } }],
    ['no data', null],
    ['missing count', { metadata: { vulnerabilities: { ...CLEAN, high: undefined } } }],
    ['string count', { metadata: { vulnerabilities: { ...CLEAN, info: '1' } } }],
    ['negative count', { metadata: { vulnerabilities: { ...CLEAN, high: -1 } } }],
    ['fractional count', { metadata: { vulnerabilities: { ...CLEAN, moderate: 0.5 } } }],
    ['unsafe count', { metadata: { vulnerabilities: { ...CLEAN, low: 2 ** 53 } } }],
    ['invalid advisory map', { ...REPORT, advisories: [] }],
    ['unexpected advisory with zero counts', { ...REPORT, advisories: { demo: ADVISORY } }],
    ...[
      { module_name: ' ' },
      { severity: 'unknown' },
      { findings: [] },
      { findings: [{ version: 10 }] },
      { patched_versions: true },
    ].map(change => [
      JSON.stringify(change),
      { ...MODERATE, advisories: { demo: { ...ADVISORY, ...change } } },
    ]),
  ]) {
    it(`alerts on ${problem}`, async () => {
      const payload = await message({}, report);
      assert.match(payload.text, /^:rotating_light: Security alert/u);
      const blocks = JSON.stringify(payload.blocks);
      assert.ok(blocks.includes(':x:'));
      assert.ok(!blocks.includes('private'));
    });
  }

  it('lists worst advisories first and counts the omitted ones', async () => {
    const advisories = Object.fromEntries(
      Array.from({ length: 11 }, (_, index) => [
        index,
        { ...ADVISORY, module_name: `pkg-${index}` },
      ]),
    );
    const payload = await message(
      {},
      {
        metadata: { vulnerabilities: { ...CLEAN, moderate: 11, critical: 1 } },
        advisories: {
          ...advisories,
          urgent: {
            ...ADVISORY,
            severity: 'critical',
            findings: [{ version: '1~rc1' }, { version: '1~rc1' }, { version: '2' }],
          },
        },
      },
    );
    const details = payload.blocks.find(block => block.type === 'section' && 'text' in block);
    assert.ok(details && 'text' in details);
    const lines = details.text.text.split('\n');
    assert.equal(lines[1], '• CRITICAL `demo-module` `1~rc1, 2` — patched in `&gt;=1.0.2`');
    assert.match(lines[2] ?? '', /^• MEDIUM `pkg-0`/u);
    assert.equal(lines.length, 12);
    assert.equal(lines.at(-1), '…and 2 more.');
  });

  it('keeps adversarial names and versions inert within Block Kit limits', async () => {
    const bad = `<!channel> @here \` *ping* \n\u202E${'&'.repeat(1000)}`;
    const malicious = {
      ...ADVISORY,
      module_name: bad,
      findings: [{ version: bad }],
      patched_versions: bad,
      title: 'private',
    };
    const payload = await message(
      { GITHUB_REF_NAME: bad },
      {
        metadata: { vulnerabilities: { ...CLEAN, moderate: 3 } },
        advisories: { one: malicious, two: malicious, three: malicious },
      },
    );
    const details = payload.blocks.find(
      block =>
        block.type === 'section' &&
        'text' in block &&
        block.text.text.includes('Dependency advisories'),
    );
    assert.ok(details && 'text' in details);
    assert.ok(details.text.text.includes('`&lt;!channel&gt; @\u200Bhere ’ *ping*  &amp;'));
    assert.ok(details.text.text.includes('…and 1 more.'));
    assert.doesNotMatch(details.text.text, /@here|<!channel>|\u202E|private/u);
  });

  it('does not recommend a version when no patch is available', async () => {
    for (const patched of [undefined, '', null, '<0.0.0']) {
      const payload = await message(
        {},
        {
          ...MODERATE,
          advisories: { demo: { ...ADVISORY, patched_versions: patched } },
        },
      );
      assert.ok(JSON.stringify(payload.blocks).includes('no patch listed'));
    }
  });
});
