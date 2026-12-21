import { useEffect, useState } from 'react';
import { RetiredRegionError } from '#src/config.js';
import { loadStoredRegion } from '#src/components/AuthProvider.js';
import { auditErrorMessage, createAuditClient } from '#src/lib/auditClient.js';
import { acceptsSourceKey, isDefaultSource } from '#src/lib/auditReplay.js';
import type {
  AuditProps,
  ComparisonResult,
  ProgressState,
} from '#src/components/test/auditTypes.js';

type AuditState =
  | { phase: 'fetching' | 'processing' | 'checking'; progress: ProgressState }
  | { phase: 'failed'; error: string }
  | { phase: 'complete'; results: ComparisonResult[] };

/** Compare each selected log once and distinguish a changed decision from an incomplete run. */
export default function useAuditLogs({ options, sourceKey, scope }: AuditProps): AuditState {
  const [state, setState] = useState<AuditState>({
    phase: 'fetching',
    progress: { current: 0, total: 0 },
  });

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;

    function fail(error: string) {
      process.exitCode = 2;
      setState({ phase: 'failed', error });
    }

    async function replay() {
      if (!sourceKey?.trim()) {
        fail(
          isDefaultSource(options.apiUrl)
            ? 'Set PERMIT_PDP_API_KEY to authorize the target PDP.'
            : 'Provide --api-key or set PERMIT_API_KEY for the source API.',
        );
        return;
      }
      const targetKey =
        process.env['PERMIT_PDP_API_KEY'] ??
        (acceptsSourceKey(options.pdpUrl) ? sourceKey : options.apiKey);
      if (!targetKey?.trim()) {
        fail('Set PERMIT_PDP_API_KEY to authorize the target PDP.');
        return;
      }
      if (!scope) await loadStoredRegion();
      if (signal.aborted) return;
      const client = await createAuditClient(options, { sourceKey, targetKey, scope, signal });
      const rows = await client.list();
      if (signal.aborted) return;
      if (rows.length === 0) {
        fail('No audit logs matched. Widen the time range or adjust the filters.');
        return;
      }
      const results: ComparisonResult[] = [];
      for (const row of rows) {
        if (signal.aborted) return;
        const progress = { current: results.length + 1, total: rows.length };
        setState({ phase: 'processing', progress });
        let operation = 'Fetching audit details';
        try {
          const result = await client.compare(row, () => {
            operation = 'PDP check';
            setState({ phase: 'checking', progress });
          });
          results.push(result);
        } catch (error) {
          results.push({ id: row.id, error: auditErrorMessage(error, operation) });
        }
      }
      if (signal.aborted) return;
      const changed = results.some(result => 'matches' in result && !result.matches);
      process.exitCode = results.some(result => 'error' in result) ? 2 : Number(changed);
      setState({ phase: 'complete', results });
    }

    replay().catch((error: unknown) => {
      if (!signal.aborted) {
        fail(
          error instanceof RetiredRegionError
            ? error.message
            : auditErrorMessage(error, 'Fetching audit logs'),
        );
      }
    });
    return () => controller.abort();
  }, [options, sourceKey, scope]);

  return state;
}
