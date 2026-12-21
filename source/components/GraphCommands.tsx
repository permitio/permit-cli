import React, { useEffect, useState } from 'react';
import { Text } from 'ink';
import Spinner from '#src/components/Spinner.js';
import { useAuth } from '#src/components/AuthProvider.js';
import { useGraphDataApi } from '#src/hooks/useGraphDataApi.js';
import { saveHTMLGraph } from '#src/components/HtmlGraphSaver.js';

export default function Graph() {
  const { scope, loading: authLoading, error: authError } = useAuth();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [noData, setNoData] = useState(false);
  const { fetchGraphData } = useGraphDataApi();

  useEffect(() => {
    if (authLoading) return;
    async function fetchData() {
      try {
        if (!scope.project_id || !scope.environment_id) {
          setError('Select a project and environment before generating a graph.');
          return;
        }
        const { data, error: fetchError } = await fetchGraphData(
          scope.project_id,
          scope.environment_id,
        );
        if (fetchError) {
          setError(fetchError);
        } else if (!data || data.nodes.length === 0) {
          setNoData(true);
        } else {
          await saveHTMLGraph(data);
        }
      } catch {
        setError('Could not save permit-graph.html. Check directory permissions and retry.');
      } finally {
        setLoading(false);
      }
    }
    void fetchData();
  }, [scope.project_id, scope.environment_id, fetchGraphData, authLoading]);

  useEffect(() => {
    if (authError || error) process.exitCode = 1;
  }, [authError, error]);

  if (authLoading || loading) {
    return (
      <Text>
        <Spinner type="dots" /> {authLoading ? 'Authenticating...' : 'Loading Permit Graph...'}
      </Text>
    );
  }

  if (authError || error) {
    return <Text color="red">{authError || error}</Text>;
  }

  if (noData) {
    return <Text>Environment does not contain any data</Text>;
  }

  return <Text>Graph generated successfully and saved as HTML!</Text>;
}
