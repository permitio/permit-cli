// The weekly scan hands off a pnpm audit file. Only counts come from history and Dependabot.
import { readFile } from 'node:fs/promises';
import type { Block, Env, Io, Message } from './slack.ts';
import {
  codeSpan,
  contextBlock,
  ended,
  escapeMrkdwn,
  fitLines,
  header,
  InputError,
  jobResult,
  mrkdwn,
  optionalCount,
  plural,
  processIo,
  runContext,
  runStep,
  section,
} from './slack.ts';

export const SECRET_NAME = 'SLACK_WEBHOOK_URL';
const SEVERITIES = ['critical', 'high', 'moderate', 'low', 'info'] as const;
const LABELS = {
  critical: 'CRITICAL',
  high: 'HIGH',
  moderate: 'MEDIUM',
  low: 'LOW',
  info: 'LOW',
};
const MAX_ADVISORIES = 10;
const OVERDUE_DAYS = 7;

type ReadReport = (path: string) => Promise<string>;
type Severity = (typeof SEVERITIES)[number];
interface Check {
  readonly state: 'clean' | 'notice' | 'alert' | 'failed';
  readonly text: string;
  readonly details?: string;
}

function record(value: unknown): Record<string, unknown> {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    throw new InputError('The report contains an invalid record.');
  }
  return value as Record<string, unknown>;
}

function advisoryText(value: unknown): string {
  if (typeof value !== 'string' || value.trim() === '') {
    throw new InputError('An advisory is missing a package name or version.');
  }
  return value;
}

function advisory(value: unknown, levels: ReadonlySet<Severity>) {
  const item = record(value);
  const severity = SEVERITIES.find(level => level === item['severity']);
  if (!severity || !levels.has(severity)) {
    throw new InputError('An advisory has an unknown or inconsistent severity.');
  }
  const name = advisoryText(item['module_name']);
  const { findings } = item;
  if (!Array.isArray(findings) || findings.length === 0) {
    throw new InputError('An advisory is missing its findings.');
  }
  const versions = new Set(findings.map(finding => advisoryText(record(finding)['version'])));
  const patched = item['patched_versions'];
  const fix =
    patched === undefined || patched === null || patched === '' || patched === '<0.0.0'
      ? 'no patch listed'
      : `patched in ${codeSpan(advisoryText(patched))}`;
  const installed = codeSpan([...versions].join(', '));
  const line = `• ${LABELS[severity]} ${codeSpan(name)} ${installed} — ${fix}`;
  return { severity, name, line };
}

function parseAudit(value: unknown): Check {
  const audit = record(value);
  if ('error' in audit) {
    throw new InputError('pnpm reported an error.');
  }
  const counts = record(record(audit['metadata'])['vulnerabilities']);
  const levels = new Set<Severity>();
  const totals: string[] = [];
  for (const level of SEVERITIES) {
    const count = counts[level];
    if (typeof count !== 'number' || !Number.isSafeInteger(count) || count < 0) {
      throw new InputError(`Invalid ${level} count.`);
    }
    if (count > 0) {
      levels.add(level);
      totals.push(`${count} ${level}`);
    }
  }
  const advisories = 'advisories' in audit ? record(audit['advisories']) : {};
  const findings = Object.values(advisories).map(item => advisory(item, levels));
  findings.sort(
    (a, b) =>
      SEVERITIES.indexOf(a.severity) - SEVERITIES.indexOf(b.severity) ||
      a.name.localeCompare(b.name),
  );
  if (levels.size === 0) return { state: 'clean', text: 'No advisories.' };
  return {
    state: levels.has('critical') || levels.has('high') ? 'alert' : 'notice',
    text: `${totals.join(', ')}.`,
    details: fitLines(
      findings.map(item => item.line),
      MAX_ADVISORIES,
    ),
  };
}

function failed(text: string): Check {
  return { state: 'failed', text };
}

async function auditCheck(env: Env, readReport: ReadReport): Promise<Check> {
  const result = jobResult(env, 'AUDIT_RESULT');
  if (result !== 'success') return failed(`The audit ${ended(result)}.`);
  const path = env['AUDIT_REPORT'];
  if (!path) return failed('The audit report is missing.');
  let raw: string;
  try {
    raw = await readReport(path);
  } catch (error) {
    if (error instanceof Error && 'code' in error && error.code === 'ENOENT') {
      return failed('The audit report is missing.');
    }
    return failed('The audit report could not be read.');
  }
  try {
    return parseAudit(JSON.parse(raw));
  } catch (error) {
    if (error instanceof SyntaxError) return failed('The audit report is not valid JSON.');
    if (error instanceof InputError) return failed(error.message);
    throw error;
  }
}

function historyCheck(env: Env): Check {
  const result = jobResult(env, 'GITLEAKS_RESULT');
  if (result !== 'success') return failed(`The history scan ${ended(result)}.`);
  const count = optionalCount(env, 'GITLEAKS_FINDINGS');
  if (count === null) return failed('The history scan returned no count.');
  return count === 0
    ? { state: 'clean', text: 'No matches.' }
    : {
        state: 'notice',
        text: `${plural(count, 'unverified match', 'unverified matches')} to review.`,
      };
}

function queueCheck(env: Env): Check {
  const result = jobResult(env, 'DEPENDABOT_RESULT');
  if (result !== 'success') return failed(`The queue check ${ended(result)}.`);
  const open = optionalCount(env, 'DEPENDABOT_OPEN');
  const oldest = optionalCount(env, 'DEPENDABOT_OLDEST_DAYS');
  if (open === null || oldest === null || (open === 0 && oldest !== 0)) {
    return failed('The queue size or age is missing or inconsistent.');
  }
  if (open === 0) return { state: 'clean', text: 'No open pull requests.' };
  const age = oldest === 0 ? 'less than a day' : plural(oldest, 'day', 'days');
  return {
    state: oldest > OVERDUE_DAYS ? 'notice' : 'clean',
    text: `${plural(open, 'open pull request', 'open pull requests')}, the oldest ${age} old.`,
  };
}

const ICON = {
  alert: ':rotating_light:',
  notice: ':warning:',
  failed: ':x:',
  clean: ':white_check_mark:',
};

/** Build one weekly message from the scan result, its three checks and the audit artifact. */
export async function buildMessage(
  env: Env,
  readReport: ReadReport = path => readFile(path, 'utf8'),
): Promise<Message | { readonly nothing: string }> {
  const context = runContext(env);
  const scan = jobResult(env, 'SCAN_RESULT');
  const audit = await auditCheck(env, readReport);
  const history = historyCheck(env);
  const checks = [
    { name: 'Dependency audit', check: audit },
    { name: 'Gitleaks (history)', check: history },
    { name: 'Dependabot queue', check: queueCheck(env) },
  ];
  const findings = checks.filter(({ check }) => check.state !== 'clean');
  if (scan === 'success' && findings.length === 0) {
    return { nothing: 'The weekly scan found nothing, so nothing is posted.' };
  }
  const urgent = scan !== 'success' || findings.some(({ check }) => check.state !== 'notice');
  const level = urgent ? 'alert' : 'notice';
  const prefix = urgent
    ? ':rotating_light: Security alert'
    : ':information_source: Security notice';
  const scanned = `${escapeMrkdwn(context.repo)} (${escapeMrkdwn(context.branch)})`;
  const noScan = audit.state === 'failed' && history.state === 'failed';
  const subject = noScan ? 'the weekly security scan failed' : 'weekly security scan';
  const summary = findings.map(({ name, check }) => `${name}: ${check.text}`);
  if (scan !== 'success') summary.unshift(`The scan job ${ended(scan)}.`);
  const text = `${prefix}: ${subject} · ${scanned}. ${summary.join(' ')}`;
  const blocks: Block[] = [];
  if (urgent) {
    blocks.push(header(`${prefix}: ${subject} · ${context.repo} (${context.branch})`));
    if (scan !== 'success') blocks.push(section(`The scan job ${ended(scan)}.`));
  } else {
    blocks.push(
      section(`:information_source: *Security notice: weekly security scan of ${scanned}*`),
    );
  }
  blocks.push({
    type: 'section',
    fields: checks.map(({ name, check }) =>
      mrkdwn(`*${name}*\n${ICON[check.state]} ${check.text}`),
    ),
  });
  if (audit.details) blocks.push(section(`*Dependency advisories*\n${audit.details}`));
  blocks.push(contextBlock(context));
  return {
    payload: { text, blocks, unfurl_links: false, unfurl_media: false },
    what: `the weekly security ${level}`,
    secretName: SECRET_NAME,
    notConfigured: 'Set PERMITIO_SECURITY_ALERTS_SLACK_WEBHOOK_URL to post the weekly results.',
  };
}

/** Post the weekly results when a scanner fails or has findings to review. */
export function main(io: Io, readReport?: ReadReport): Promise<number> {
  return runStep(io, () => buildMessage(io.env, readReport));
}

if (import.meta.main) {
  process.exitCode = await main(processIo());
}
