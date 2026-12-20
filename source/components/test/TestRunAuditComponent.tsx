import React, { useCallback, useEffect, useState } from 'react';
import { Text } from 'ink';
import useLogs from '#src/hooks/useAuditLogs.js';
import type {
  AuditLog,
  CommandOptions,
  ComparisonResult,
  DetailedAuditLog,
  ProcessPhase,
  ProgressState,
} from '#src/components/test/auditTypes.js';
import { createPdpRequest, normalizeDetailedLog } from '#src/components/test/auditUtils.js';
import ErrorView from '#src/components/test/views/ErrorView.js';
import LoadingView from '#src/components/test/views/LoadingView.js';
import ResultsView from '#src/components/test/views/ResultsView.js';

const TestRunAuditComponent: React.FC<{ options: CommandOptions }> = ({ options }) => {
  // State
  const [loading, setLoading] = useState(true);
  const [phase, setPhase] = useState<ProcessPhase>('fetching');
  const [error, setError] = useState<string | null>(null);
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([]);
  const [detailedLogs, setDetailedLogs] = useState<DetailedAuditLog[]>([]);
  const [results, setResults] = useState<ComparisonResult[]>([]);
  const [progress, setProgress] = useState<ProgressState>({
    current: 0,
    total: 0,
  });

  // Hooks
  const { getAuditLogs, getAuditLogDetails, checkPdpPermission } = useLogs();

  /**
   * Format error message based on error content
   */
  const formatErrorMessage = useCallback(
    (errorMsg: unknown, defaultMsg: string) => {
      if (typeof errorMsg === 'string') {
        if (errorMsg.includes('401') || errorMsg.includes('unauthorized')) {
          return `Authentication failed: ${errorMsg}. Please log in again.`;
        }
        if (errorMsg.includes('403') || errorMsg.includes('forbidden')) {
          return `Permission denied: You don't have access to audit logs.`;
        }
        if (errorMsg.includes('ECONNREFUSED') || errorMsg.includes('failed to fetch')) {
          return `Connection refused: Unable to connect to ${errorMsg.includes('PDP') ? options.pdpUrl : 'API server'}`;
        }
      }

      return defaultMsg;
    },
    [options.pdpUrl],
  );

  /**
   * Fetches audit logs based on filter options
   */
  const fetchAuditLogs = useCallback(async () => {
    try {
      setPhase('fetching');

      // Parse and prepare filter options
      const filterOptions = {
        timeFrame: options.timeFrame,
        sourcePdp: options.sourcePdp,
        users: options.users,
        resources: options.resources,
        tenant: options.tenant,
        action: options.action,
        decision:
          options.decision === 'allow' || options.decision === 'deny'
            ? options.decision === 'allow'
            : undefined,
        maxLogs: options.maxLogs, // Pass the maxLogs parameter
      };

      const { data, error: requestError } = await getAuditLogs(filterOptions);

      if (requestError) {
        throw new Error(formatErrorMessage(requestError, 'Failed to fetch audit logs'));
      }

      if (!data || !Array.isArray(data.data)) {
        throw new Error('Invalid response format for audit logs');
      }

      const auditLogsData = data.data as AuditLog[];
      setAuditLogs(auditLogsData);
      setProgress({ current: 0, total: auditLogsData.length });

      if (auditLogsData.length === 0) {
        setLoading(false);
        setPhase('complete');
      }
    } catch (error_) {
      setError(error_ instanceof Error ? error_.message : String(error_));
      setLoading(false);
    }
  }, [options, getAuditLogs, formatErrorMessage]);

  /**
   * Fetches detailed information for each audit log
   */
  const fetchDetailedLogs = useCallback(async () => {
    if (auditLogs.length === 0) return;

    try {
      setPhase('processing');
      const detailed: DetailedAuditLog[] = [];

      for (let i = 0; i < auditLogs.length; i++) {
        const log = auditLogs[i];
        if (!log) continue;

        setProgress({ current: i + 1, total: auditLogs.length });

        // Fetch detailed log
        const { data, error: requestError } = await getAuditLogDetails(log.id);

        if (requestError || !data) {
          continue;
        }

        // Process and normalize the log data
        const detailedLog = normalizeDetailedLog(data, log);
        if (detailedLog) {
          detailed.push(detailedLog);
        }
      }

      setDetailedLogs(detailed);
      setProgress({ current: 0, total: detailed.length });

      if (detailed.length === 0) {
        setLoading(false);
        setPhase('complete');
      }
    } catch (error_) {
      setError(error_ instanceof Error ? error_.message : String(error_));
      setLoading(false);
    }
  }, [auditLogs, getAuditLogDetails]);

  /**
   * Validates that the PDP is accessible
   */
  const validatePdpConnection = useCallback(
    async (log: DetailedAuditLog): Promise<void> => {
      try {
        const request = createPdpRequest(log);
        const { error: requestError } = await checkPdpPermission(request, options.pdpUrl);

        if (requestError) {
          throw new Error(formatErrorMessage(requestError, `PDP check failed: ${requestError}`));
        }
      } catch (error_) {
        throw new Error(
          `PDP at ${options.pdpUrl} is not accessible: ${error_ instanceof Error ? error_.message : String(error_)}`,
          { cause: error_ },
        );
      }
    },
    [options.pdpUrl, checkPdpPermission, formatErrorMessage],
  );

  /**
   * Runs all checks against the target PDP
   */
  const runCheckFunctions = useCallback(async () => {
    if (detailedLogs.length === 0) return;

    try {
      setPhase('checking');
      const comparisonResults: ComparisonResult[] = [];

      // Ensure PDP is accessible with a test call
      if (detailedLogs.length > 0 && detailedLogs[0]) {
        await validatePdpConnection(detailedLogs[0]);
      } else {
        throw new Error('No detailed logs available to validate PDP connection');
      }

      // Process each log
      for (let i = 0; i < detailedLogs.length; i++) {
        const log = detailedLogs[i];
        if (!log) continue;

        setProgress({ current: i + 1, total: detailedLogs.length });

        try {
          const request = createPdpRequest(log);
          const { data, error: requestError } = await checkPdpPermission(request, options.pdpUrl);

          if (requestError) {
            throw new Error(`PDP check failed: ${requestError}`);
          }

          // Data might have different structures depending on PDP version
          // Use type assertion to handle potential API differences
          const responseData = data as unknown as {
            allow?: boolean;
            allowed?: boolean;
            result?: boolean;
          };

          const allowed = responseData?.allow || responseData?.allowed || responseData?.result;

          comparisonResults.push({
            auditLog: log,
            originalDecision: Boolean(log.decision),
            newDecision: Boolean(allowed),
            matches: Boolean(log.decision) === Boolean(allowed),
          });
        } catch (error_) {
          comparisonResults.push({
            auditLog: log,
            originalDecision: Boolean(log.decision),
            newDecision: false,
            matches: false,
            error: error_ instanceof Error ? error_.message : String(error_),
          });
        }
      }

      setResults(comparisonResults);
      setLoading(false);
      setPhase('complete');
    } catch (error_) {
      setError(error_ instanceof Error ? error_.message : String(error_));
      setLoading(false);
    }
  }, [detailedLogs, validatePdpConnection, checkPdpPermission, options.pdpUrl]);

  // ========================
  // Process Orchestration
  // ========================

  // Fetch audit logs immediately on component mount
  useEffect(() => {
    fetchAuditLogs();
  }, [fetchAuditLogs]);

  // Fetch detailed logs once we have audit logs
  useEffect(() => {
    if (auditLogs.length > 0) {
      fetchDetailedLogs();
    }
  }, [auditLogs, fetchDetailedLogs]);

  // Run checks once we have detailed logs
  useEffect(() => {
    if (detailedLogs.length > 0) {
      runCheckFunctions();
    }
  }, [detailedLogs, runCheckFunctions]);

  // ========================
  // UI Rendering
  // ========================

  if (error) {
    return <ErrorView error={error} />;
  }

  if (loading) {
    return <LoadingView phase={phase} progress={progress} />;
  }

  if (results.length === 0) {
    return <Text>No audit logs found matching the criteria or all logs failed to process.</Text>;
  }

  return <ResultsView results={results} pdpUrl={options.pdpUrl} />;
};

export default TestRunAuditComponent;
