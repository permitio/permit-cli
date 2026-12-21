import React, { useEffect, useState } from 'react';
import { Text } from 'ink';
import type { PermitResource, TrinoOptions } from '#src/components/env/trino/types.js';
import { useTrinoProcessor } from '#src/hooks/trino/useTrinoProcessor.js';

export default function TrinoComponent(props: TrinoOptions): React.ReactElement {
  const { processTrinoSchema, status, errorMessage } = useTrinoProcessor();
  const [createdResources, setCreatedResources] = useState<PermitResource[]>([]);
  const [syncError, setSyncError] = useState<string | null>(null);

  useEffect(() => {
    processTrinoSchema(props)
      .then(setCreatedResources)
      .catch((error: unknown) => {
        process.exitCode = 1;
        setSyncError(error instanceof Error ? error.message : 'Failed to sync Trino schema');
      });
  }, []);

  if (syncError !== null || status === 'error') {
    return <Text color="red">Error: {syncError ?? errorMessage}</Text>;
  }
  if (status === 'processing') {
    return <Text>Processing Trino schema and syncing with Permit...</Text>;
  }
  if (status === 'done') {
    // Group resources by type
    const grouped: Record<string, string[]> = {};
    for (const resource of createdResources) {
      let type = '';
      if (resource.key === 'trino_sys') {
        type = 'System';
      } else {
        const match = resource.key.match(/^trino_(?<type>materialized_view|[a-z]+)_/u);
        type =
          match?.groups?.['type']
            ?.replaceAll('_', ' ')
            .replaceAll(/\b\w/gu, letter => letter.toUpperCase()) ?? 'Other';
      }
      if (!grouped[type]) {
        grouped[type] = [];
      }
      const arr = grouped[type]!;
      arr.push(resource.name);
    }
    // Sort types in a preferred order
    const typeOrder = [
      'Catalog',
      'Schema',
      'Table',
      'View',
      'Materialized View',
      'Column',
      'Function',
      'Procedure',
      'System',
      'Other',
    ];
    const sortedTypes = Object.keys(grouped).toSorted((a, b) => {
      const ia = typeOrder.indexOf(a);
      const ib = typeOrder.indexOf(b);
      if (ia === -1 && ib === -1) return a.localeCompare(b);
      if (ia === -1) return 1;
      if (ib === -1) return -1;
      return ia - ib;
    });
    return (
      <>
        <Text>Trino schema successfully synced with Permit!</Text>
        {sortedTypes.map(type => {
          const items = grouped[type] ?? [];
          return (
            <Text key={type}>
              {`${type}s`} ({items.length})
              {items
                .toSorted((a, b) => a.localeCompare(b))
                .map(name => `\n  - ${name}`)
                .join('')}
            </Text>
          );
        })}
      </>
    );
  }
  return <Text>Ready to process Trino schema...</Text>;
}
