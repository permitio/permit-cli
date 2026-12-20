import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { PostingJob } from './run-failed-step.ts';
import { jobsWithStep, RUN_FAILED_STEP } from './run-failed-step.ts';
import { buildPreviews, MESSAGES } from './slack-previews.ts';
import type { SlackPayload } from './slack.ts';
import { TRUNCATED, validatePayload } from './slack.ts';

const previews = await buildPreviews();

function jobNames(jobs: readonly PostingJob[]): string[] {
  return jobs.map(({ file, job }) => `${file} ${job}`).toSorted();
}

function mrkdwn(payload: SlackPayload) {
  return payload.blocks.flatMap(block => {
    if (block.type === 'header') return [];
    if (block.type === 'context') return block.elements;
    return 'text' in block ? [block.text] : block.fields;
  });
}

describe('Slack previews', () => {
  it('covers every workflow job running a Slack script', async () => {
    const jobs = await jobsWithStep(step => /[\w-]+-slack\.ts\b/u.test(step.run ?? ''));
    assert.ok(jobs.length > 0);
    assert.deepEqual(jobNames(MESSAGES.map(message => message.job)), jobNames(jobs));
  });

  it('runs the fallback from each workflow that has one', async () => {
    const jobs = await jobsWithStep(step => step.name === RUN_FAILED_STEP);
    const fallbacks = MESSAGES.filter(message =>
      message.cases.some(entry => entry.case === 'fallback'),
    );
    assert.ok(jobs.length > 0);
    assert.deepEqual(jobNames(fallbacks.map(message => message.job)), jobNames(jobs));
    for (const preview of previews.filter(entry => entry.case === 'fallback')) {
      assert.ok(preview.payload, `${preview.message} fallback posted nothing`);
    }
  });

  it('names each preview once and explains when to expect it', () => {
    const names = previews.map(preview => `${preview.message}--${preview.case}`);
    assert.equal(new Set(names).size, names.length);
    for (const preview of previews) {
      assert.match(preview.when, /^[^\n]+\.$/u, preview.case);
    }
  });

  it('includes untrusted input in every worst case without mentions, links or formatting', () => {
    const worst = previews.filter(preview => preview.case === 'worst-case');
    assert.deepEqual(
      worst.map(entry => entry.message),
      MESSAGES.map(entry => entry.message),
    );
    for (const { payload, message } of worst) {
      assert.ok(payload, message);
      const texts = [payload.text, ...mrkdwn(payload).map(entry => entry.text)].join('\n');
      assert.match(texts, /&lt;!channel&gt;/u, message);
      assert.doesNotMatch(
        texts,
        /<!channel>|@here|<https:\/\/evil\.example|`code`|\u202E/u,
        message,
      );
      // Code spans display their contents literally.
      const outsideCode = texts.replaceAll(/`[^`\n]*`/gu, '');
      assert.doesNotMatch(outsideCode, /\*bold\*|_italic_|~strike~/u, message);
    }
  });

  for (const { message, case: name, payload } of previews) {
    it(`${message}--${name} fits Block Kit without truncation`, () => {
      if (!payload) {
        assert.equal(`${message}--${name}`, 'security--clean');
        return;
      }
      assert.deepEqual(validatePayload(payload), payload);
      const json = JSON.stringify(payload);
      assert.ok(!json.includes(TRUNCATED));
      assert.doesNotMatch(
        json,
        /\b(?:ended|result:|job|step) (?:success|failure|cancelled|skipped)\b/u,
      );
      for (const text of mrkdwn(payload)) {
        assert.equal(text.verbatim, true, text.text);
      }
    });
  }
});
