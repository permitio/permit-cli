import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

export function securitySummary(audit, history, queue, now = Date.now()) {
  const levels = ['critical', 'high', 'moderate', 'low', 'info'];
  const counts = audit.metadata?.vulnerabilities;
  assert.ok(counts && !audit.error, 'Missing dependency audit results');
  for (const level of levels) {
    assert.ok(Number.isSafeInteger(counts[level]) && counts[level] >= 0, 'Invalid advisory count');
  }

  assert.ok(Array.isArray(history), 'Missing history scan results');
  assert.ok(Array.isArray(queue), 'Missing Dependabot queue');
  const ages = queue.map(({ createdAt }) => {
    const age = now - Date.parse(createdAt);
    assert.ok(Number.isFinite(age), 'Invalid Dependabot PR date');
    return Math.floor(age / 86_400_000);
  });
  const oldest = Math.max(0, ...ages);
  if (history.length === 0 && !levels.some(level => counts[level]) && oldest <= 7) return '';

  const serious = history.length > 0 || counts.critical || counts.high;
  const severity = serious ? 'Alert' : 'Notice';
  const totals = levels.map(level => `${counts[level]} ${level}`).join(', ');
  return [
    `${severity}. Dependency advisories include ${totals}.`,
    `History scan found ${history.length} potential secrets.`,
    `Dependabot has ${queue.length} open PRs. Oldest age in days is ${oldest}.`,
  ].join(' ');
}

const report = name => JSON.parse(readFileSync(join(process.env.RUNNER_TEMP, name), 'utf8'));

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const message = securitySummary(
    report('audit.json'),
    report('history.json'),
    report('queue.json'),
  );
  if (message) console.log(`SECURITY_SUMMARY=${message}`);
}
