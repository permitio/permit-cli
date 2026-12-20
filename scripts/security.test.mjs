import { expect, it } from 'vitest';
import { securitySummary } from './security.mjs';

const clean = { critical: 0, high: 0, moderate: 0, low: 0, info: 0 };
const audit = { metadata: { vulnerabilities: clean } };

it('distinguishes clean runs, ordinary findings and alerts without leaking report data', () => {
  expect(securitySummary(audit, [], [])).toBe('');
  const moderate = { metadata: { vulnerabilities: { ...clean, moderate: 1 } } };
  expect(securitySummary(moderate, [], [])).toContain('Notice.');
  const severe = { metadata: { vulnerabilities: { ...clean, high: 1 } } };
  expect(securitySummary(severe, [], [])).toContain('Alert.');
  const summary = securitySummary(audit, [{ Secret: 'fixture-secret' }], []);
  expect(summary).toContain('1 potential secrets');
  expect(summary).not.toContain('fixture-secret');
});

it('flags a Dependabot queue older than one week', () => {
  const queue = [{ createdAt: '2026-01-01' }];
  expect(securitySummary(audit, [], queue, Date.parse('2026-01-08'))).toBe('');
  expect(securitySummary(audit, [], queue, Date.parse('2026-01-09'))).toContain('1 open PRs');
});

it('fails on incomplete or unreadable scanner output', () => {
  expect(() => securitySummary({ error: true }, [], [])).toThrow();
  expect(() => securitySummary({ metadata: { vulnerabilities: {} } }, [], [])).toThrow();
  expect(() => securitySummary(audit, null, [])).toThrow();
  expect(() => securitySummary(audit, [], null)).toThrow();
  expect(() => securitySummary(audit, [], [{}])).toThrow();
});
