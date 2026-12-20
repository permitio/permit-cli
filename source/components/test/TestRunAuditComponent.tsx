import React from 'react';
import useAuditLogs from '#src/hooks/useAuditLogs.js';
import type { AuditProps } from '#src/components/test/auditTypes.js';
import ErrorView from '#src/components/test/views/ErrorView.js';
import LoadingView from '#src/components/test/views/LoadingView.js';
import ResultsView from '#src/components/test/views/ResultsView.js';

export default function TestRunAuditComponent(props: AuditProps) {
  const state = useAuditLogs(props);
  if (state.phase === 'failed') return <ErrorView error={state.error} />;
  if (state.phase === 'complete') {
    return <ResultsView results={state.results} pdpUrl={props.options.pdpUrl} />;
  }
  return <LoadingView phase={state.phase} progress={state.progress} />;
}
