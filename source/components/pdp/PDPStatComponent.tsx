import React, { useCallback, useEffect, useState } from 'react';
import { Box, Newline, Text } from 'ink';
import Spinner from '#src/components/Spinner.js';
import { useAuth } from '#src/components/AuthProvider.js';
import type { PDPStatsProps } from '#src/commands/pdp/stats.js';
import { getPermitApiStatisticsUrl } from '#src/config.js';
import TableComponent from '#src/components/ui/Table.js';
import { fetchUtil, MethodE } from '#src/utils/fetchUtil.js';

const isObjectEmpty = (object: object | undefined) => {
  if (!object) return;
  return Object.keys(object).length === 0;
};

export default function PDPStatComponent({ options }: PDPStatsProps) {
  // State to store API errors
  const [error, setError] = useState<string | undefined>('');

  // Get authentication details from the AuthProvider
  const auth = useAuth();

  // State To Store Statistics URL

  const [statisticsURL, _] = useState<string>(
    `${options.statsUrl || getPermitApiStatisticsUrl()}/${auth.scope.project_id || options.projectKey}/${auth.scope.environment_id || options.environmentKey}/pdps`,
  );

  // State to store API response data
  const [res, setRes] = useState<{ data: object[] | undefined }>({
    data: undefined,
  });

  // ✅ Wrap queryPDP in useCallback to prevent unnecessary re-creations
  const queryPDP = useCallback(async () => {
    try {
      const response = await fetchUtil(statisticsURL, MethodE.GET, auth.authToken);
      if (response.success) {
        setRes((response as any).data);
      } else {
        console.error('Error fetching PDP stats:', response.error);
        setError(response.error);
      }
    } catch (error_) {
      setError(error_ instanceof Error ? error_.message : String(error_));
    }
  }, [auth.authToken, statisticsURL]); // 🔥 Dependencies: Only re-create if `apiKey` changes

  useEffect(() => {
    queryPDP(); // Immediate call
    if (!options.top) return;
    const intervalId = setInterval(queryPDP, 3000);
    return () => clearInterval(intervalId);
  }, [queryPDP, options]); // 🔥 Now depends on queryPDP

  return (
    <>
      {/* If there is data, render the table component */}
      {res?.data && !isObjectEmpty(res?.data) && res?.data?.length > 0 && (
        <TableComponent
          data={res?.data || []}
          headers={['id', 'active', 'pdp_version', 'opa_version']} // Define which columns to display
          headersHexColor={'#89CFF0'} // Light blue header color
        />
      )}

      {/* If there is no data and no error, show a loading spinner */}
      {res?.data === undefined && error === '' && <Spinner type="dots" />}

      {/* If there is an error, display the error message */}
      {error && (
        <Box>
          <Text color="red">Request failed: {error}</Text>
          <Newline />
          <Text>{JSON.stringify(res)}</Text> {/* Show raw API response for debugging */}
        </Box>
      )}
      {/* If the result is empty array , print message there is no pdps for that environment */}
      {res?.data?.length === 0 && (
        <Box>
          <Text color="blue">PDP Was Not Configure For Environment</Text>
          <Newline />
          {/* Show raw API response for debugging */}
        </Box>
      )}
    </>
  );
}
