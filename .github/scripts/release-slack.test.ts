import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { buildMessage, main } from './release-slack.ts';
import { posted, recordingIo, RUNNER_ENV, WEBHOOK } from './slack-testing.ts';
import { validatePayload } from './slack.ts';

const REPO = `${RUNNER_ENV.GITHUB_SERVER_URL}/${RUNNER_ENV.GITHUB_REPOSITORY}`;
const RUN_LINK = `<${REPO}/actions/runs/${RUNNER_ENV.GITHUB_RUN_ID}|View the run>`;

function releaseTag(tag: string) {
  return {
    GITHUB_REF_NAME: tag,
    RELEASE_TAG: tag,
    RELEASE_URL: `${REPO}/releases/tag/${encodeURIComponent(tag)}`,
  };
}

const ENV = {
  ...RUNNER_ENV,
  GITHUB_EVENT_NAME: 'release',
  ...releaseTag('v1.2.3'),
  BUILD_RESULT: 'success',
  PUBLISH_RESULT: 'success',
  RELEASE_NAME: 'New commands',
  RELEASE_PRERELEASE: 'false',
  SLACK_WEBHOOK_URL: WEBHOOK,
};

describe('npm release announcement', () => {
  it('links the exact published version, release and run', async () => {
    const { io, recorded } = recordingIo(ENV);
    assert.equal(await main(io), 0);
    assert.equal(recorded.calls.length, 1);
    assert.equal(recorded.calls[0]?.url, WEBHOOK);
    const [payload] = posted(recorded);
    assert.ok(payload);
    assert.equal(payload.text, ':rocket: Permit CLI 1.2.3 is on npm as a stable release (latest).');
    const [, fields] = payload.blocks;
    assert.ok(fields && 'fields' in fields);
    assert.deepEqual(
      fields.fields.map(field => field.text),
      [
        `*Release*\n<${ENV.RELEASE_URL}|New commands>`,
        '*npm*\n<https://www.npmjs.com/package/@permitio/cli/v/1.2.3|@permitio/cli 1.2.3>',
      ],
    );
    assert.ok(JSON.stringify(payload.blocks).includes(RUN_LINK));
    assert.deepEqual(recorded.lines, ['Posted the release announcement to Slack.']);
  });

  it('names the next dist-tag and uses the tag for unnamed pre-releases', () => {
    const tag = '1.2.3-rc.1';
    const { payload } = buildMessage({
      ...ENV,
      ...releaseTag(tag),
      RELEASE_NAME: '',
      RELEASE_PRERELEASE: 'true',
    });
    assert.match(payload.text, /1\.2\.3-rc\.1 is on npm as a pre-release \(next\)/u);
    assert.ok(JSON.stringify(payload.blocks).includes(`/releases/tag/${tag}|${tag}>`));
    assert.ok(JSON.stringify(payload.blocks).includes(`@permitio/cli/v/${tag}|`));
  });

  it('keeps untrusted release text inert and inside the field limit', () => {
    const { payload } = buildMessage({
      ...ENV,
      RELEASE_NAME: `<!channel> @here *ping*\n${'&'.repeat(3000)}`,
    });
    assert.deepEqual(validatePayload(payload), payload);
    const [, field] = payload.blocks;
    assert.ok(field && 'fields' in field);
    assert.equal(field.fields[0]?.verbatim, true);
    assert.ok(field.fields[0]?.text.includes('&lt;!channel&gt; @\u200Bhere ∗ping∗ &amp;'));
  });
});

describe('release failures', () => {
  for (const job of [
    { variable: 'BUILD_RESULT', name: 'Build' },
    { variable: 'PUBLISH_RESULT', name: 'Publish to npm' },
  ]) {
    for (const [result, words] of Object.entries({
      failure: 'failed',
      cancelled: 'was cancelled',
      skipped: 'did not run',
    })) {
      it(`alerts when ${job.name} ends in ${result}`, async () => {
        const { io, recorded } = recordingIo({ ...ENV, [job.variable]: result });
        assert.equal(await main(io), 0);
        const [payload] = posted(recorded);
        assert.ok(payload);
        assert.equal(
          payload.text,
          `:x: Release failed for Permit CLI 1.2.3. ${job.name} ${words}.`,
        );
        const text = JSON.stringify(payload.blocks);
        assert.ok(text.includes(`:x: ${job.name} ${words}`));
        const links = Array.from(
          text.matchAll(/<(?<url>[^|>]+)\|/gu),
          match => match.groups?.['url'],
        );
        assert.deepEqual(links, [
          ENV.RELEASE_URL,
          `${REPO}/commit/${ENV.GITHUB_SHA}`,
          `${REPO}/actions/runs/${ENV.GITHUB_RUN_ID}`,
        ]);
      });
    }
  }

  it('reports the failed build and skipped publish even if the tag itself was rejected', () => {
    const { payload } = buildMessage({
      ...ENV,
      BUILD_RESULT: 'failure',
      PUBLISH_RESULT: 'skipped',
      ...releaseTag('<!here>'),
      RELEASE_NAME: '',
    });
    assert.equal(
      payload.text,
      ':x: Release failed for Permit CLI &lt;!here&gt;. Build failed. Publish to npm did not run.',
    );
    assert.deepEqual(validatePayload(payload), payload);
    const [, fields] = payload.blocks;
    assert.ok(fields && 'fields' in fields);
    assert.equal(
      fields.fields[0]?.text,
      `*Release*\n<${REPO}/releases/tag/%3C!here%3E|&lt;!here&gt;>`,
    );
    assert.equal(
      fields.fields[1]?.text,
      '*Jobs*\n:x: Build failed\n:x: Publish to npm did not run',
    );
  });

  it('marks both jobs when the workflow was cancelled before publish', () => {
    const { payload } = buildMessage({
      ...ENV,
      BUILD_RESULT: 'cancelled',
      PUBLISH_RESULT: 'skipped',
    });
    assert.equal(
      payload.text,
      ':x: Release failed for Permit CLI 1.2.3. Build was cancelled. Publish to npm did not run.',
    );
    assert.deepEqual(validatePayload(payload), payload);
  });

  for (const broken of [
    { BUILD_RESULT: 'neutral' },
    { PUBLISH_RESULT: '' },
    { RELEASE_PRERELEASE: 'true' },
    { RELEASE_PRERELEASE: '' },
    { RELEASE_TAG: '' },
    releaseTag('latest'),
    releaseTag('v1.2.3-rc.1'),
    releaseTag('v1.2.03'),
    releaseTag('v1.2.3+extra'),
    releaseTag('v9007199254740992.2.3'),
    { ...releaseTag('v1.2.3-01'), RELEASE_PRERELEASE: 'true' },
    { ...releaseTag('v1.2.3-rc..1'), RELEASE_PRERELEASE: 'true' },
    { ...releaseTag('..'), BUILD_RESULT: 'failure' },
    { RELEASE_URL: 'https://example.invalid/releases/tag/v1.2.3' },
    { RELEASE_URL: `${REPO}/releases/tag/v1.2.4` },
    { RELEASE_URL: `${ENV.RELEASE_URL}%XX` },
    { RELEASE_URL: `${ENV.RELEASE_URL}>|<!channel>` },
  ]) {
    const input = 'RELEASE_TAG' in broken ? `tag '${broken.RELEASE_TAG}'` : JSON.stringify(broken);
    it(`rejects ${input} before posting`, async () => {
      const { io, recorded } = recordingIo({ ...ENV, ...broken });
      assert.equal(await main(io), 2);
      assert.equal(recorded.calls.length, 0);
    });
  }

  it('fails without the upstream webhook, while a fork can skip with a notice', async () => {
    const upstream = recordingIo({ ...ENV, SLACK_WEBHOOK_URL: '' });
    assert.equal(await main(upstream.io), 1);
    assert.equal(upstream.recorded.calls.length, 0);
    assert.match(upstream.recorded.lines[0] ?? '', /^::error title=Slack not configured/u);
    const fork = recordingIo({
      ...ENV,
      GITHUB_REPOSITORY: 'someone/permit-cli',
      RELEASE_URL: 'https://github.com/someone/permit-cli/releases/tag/v1.2.3',
      SLACK_WEBHOOK_URL: '',
    });
    assert.equal(await main(fork.io), 0);
    assert.equal(fork.recorded.calls.length, 0);
    assert.match(fork.recorded.lines[0] ?? '', /^::notice title=Slack not configured/u);
  });

  for (const result of ['success', 'failure']) {
    it(`fails when Slack refuses the ${result} post`, async () => {
      const { io, recorded } = recordingIo({ ...ENV, PUBLISH_RESULT: result }, [
        new Response('invalid_blocks', { status: 400 }),
      ]);
      assert.equal(await main(io), 1);
      assert.equal(recorded.calls.length, 1);
      assert.match(recorded.lines[0] ?? '', /Slack post failed.*invalid_blocks/u);
    });
  }
});
