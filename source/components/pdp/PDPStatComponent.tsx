import React, { useEffect, useState } from 'react';
import { Text } from 'ink';
import Spinner from '#src/components/Spinner.js';
import { useAuth } from '#src/components/AuthProvider.js';
import type { PDPStatsProps } from '#src/commands/pdp/stats.js';
import { getPermitApiStatisticsUrl } from '#src/config.js';
import TableComponent from '#src/components/ui/Table.js';
import { fetchUtil, MethodE } from '#src/utils/fetchUtil.js';

type StatsResult = { data: object[] } | { error: string };

export default function PDPStatComponent({ options }: PDPStatsProps) {
  const { authToken, scope } = useAuth();
  const project = scope.project_id || options.projectKey;
  const environment = scope.environment_id || options.environmentKey;
  const baseUrl = options.statsUrl || getPermitApiStatisticsUrl();
  const statisticsUrl = `${baseUrl}/${project}/${environment}/pdps`;
  const [result, setResult] = useState<StatsResult>();

  useEffect(() => {
    const queryPDP = async () => {
      const response = await fetchUtil<{ data: unknown }>(statisticsUrl, MethodE.GET, authToken);
      const rows = response.data?.data;
      if (
        response.success &&
        Array.isArray(rows) &&
        rows.every(row => row && typeof row === 'object' && !Array.isArray(row))
      ) {
        setResult({ data: rows });
        return;
      }

      if (!options.top) process.exitCode = 1;
      setResult({ error: response.error || 'Invalid PDP statistics response' });
    };

    void queryPDP();
    if (!options.top) return;
    const intervalId = setInterval(queryPDP, 3000);
    return () => clearInterval(intervalId);
  }, [authToken, statisticsUrl, options.top]);

  if (!result) return <Spinner type="dots" />;
  if ('error' in result) return <Text color="red">Request failed: {result.error}</Text>;
  if (result.data.length === 0) {
    return <Text color="blue">No PDPs configured for this environment.</Text>;
  }

  return (
    <TableComponent
      data={result.data}
      headers={['id', 'active', 'pdp_version', 'opa_version']}
      headersHexColor={'#89CFF0'}
    />
  );
}
