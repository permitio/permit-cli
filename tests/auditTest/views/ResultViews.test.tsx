import React from 'react';
import { cleanup, render } from 'ink-testing-library';
import { afterEach, describe, expect, it } from 'vitest';
import ResultsView from '#src/components/test/views/ResultsView.js';
import type { Comparison } from '#src/components/test/auditTypes.js';

const matched: Comparison = {
  id: 'one',
  user: 'alice',
  resource: 'book:edition',
  action: 'read',
  tenant: 'library',
  originalDecision: true,
  newDecision: true,
  matches: true,
};
const changed = { ...matched, id: 'two', newDecision: false, matches: false };
const skipped = { id: 'three', error: 'PDP connection failed' };
const pdpUrl = 'http://localhost:7766';

afterEach(cleanup);

describe('audit results', () => {
  it('counts each error separately from actual decisions', () => {
    const { lastFrame } = render(
      <ResultsView results={[matched, changed, skipped]} pdpUrl={pdpUrl} />,
    );
    const text = lastFrame();
    expect(text).toContain(`Compared 2 audit logs against PDP at ${pdpUrl}`);
    expect(text).toContain('1 match, 1 difference, 1 skipped');
    expect(text).toContain('Differences found:');
    expect(text).toContain('Audit log: two');
    expect(text).toContain('User: alice');
    expect(text).toContain('Resource: book:edition');
    expect(text).toContain('Action: read');
    expect(text).toContain('Tenant: library');
    expect(text).toContain('Original: ALLOW, New: DENY');
    expect(text).toContain('Audit log three skipped. PDP connection failed');
    expect(text).not.toContain('All decisions match');
  });

  it('shows a success message for complete matches', () => {
    const { lastFrame } = render(<ResultsView results={[matched]} pdpUrl={pdpUrl} />);
    expect(lastFrame()).toContain('All decisions match!');
    expect(lastFrame()).not.toContain('Differences found:');
  });

  it('never calls empty comparisons a success', () => {
    const { lastFrame } = render(<ResultsView results={[]} pdpUrl={pdpUrl} />);
    expect(lastFrame()).not.toContain('All decisions match');
  });
});
