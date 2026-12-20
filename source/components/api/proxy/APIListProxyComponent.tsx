import React, { useEffect, useMemo } from 'react';
import { Box, Static, Text } from 'ink';
import Spinner from '#src/components/Spinner.js';
import { useAuth } from '#src/components/AuthProvider.js';
import { useListProxy } from '#src/hooks/useListProxy.js';
import type { infer as zInfer } from 'zod';
import type { options as apiOptions } from '#src/commands/api/list/proxy.js';
import TableComponent from '#src/components/ui/Table.js';

interface Props {
  options: zInfer<typeof apiOptions>;
}

export default function APIListProxyTableComponent({ options }: Props) {
  const { scope } = useAuth();
  const { status, errorMessage, proxies, totalCount, listProxies } = useListProxy(
    options.page,
    options.perPage,
  );

  // Fetch proxies on mount & dependency changes
  useEffect(() => {
    listProxies(options.all);
  }, [
    listProxies,
    options.page,
    options.perPage,
    options.all,
    scope.project_id,
    scope.environment_id,
  ]);

  // Prepare table data
  const tableData = useMemo(
    () =>
      proxies.map((proxy, i) => {
        const urlsOnly =
          Array.isArray(proxy.mapping_rules) && proxy.mapping_rules.length > 0
            ? proxy.mapping_rules.map(rule => rule.url).join(', ')
            : '';

        // Full pretty‐printed rule details
        const fullDetails =
          Array.isArray(proxy.mapping_rules) && proxy.mapping_rules.length > 0
            ? proxy.mapping_rules
                .map(rule => {
                  const parts = [rule.url, `(${rule.http_method.toUpperCase()})`];
                  if (rule.resource) parts.push(`→ ${rule.resource}`);
                  if (rule.action) parts.push(`[action: ${rule.action}]`);
                  if (rule.priority !== null && rule.priority !== undefined) {
                    parts.push(`(prio: ${rule.priority})`);
                  }

                  // NEW: url_type
                  if (rule.url_type) parts.push(`[type: ${rule.url_type}]`);

                  // NEW: headers
                  const hdrs = Object.entries(rule.headers || {})
                    .map(([headerKey, headerValue]) => `${headerKey}=${headerValue}`)
                    .join(', ');
                  if (hdrs) parts.push(`[headers: ${hdrs}]`);

                  return parts.join(' ');
                })
                .join(', ')
            : '';

        return {
          '#': (options.page - 1) * options.perPage + i + 1,
          key: options.expandKey ? proxy.key : `${proxy.key.slice(0, 7)}...`,
          secret: proxy.secret,
          name: proxy.name,
          auth_mechanism: proxy.auth_mechanism,
          mapping_rules: options.expandKey ? fullDetails : urlsOnly,
        };
      }),
    [proxies, options.page, options.perPage, options.expandKey],
  );

  const headers = ['#', 'key', 'secret', 'name', 'auth_mechanism', 'mapping_rules'];

  if (status === 'processing') {
    return (
      <Box>
        <Text>
          <Spinner type="dots" /> Loading proxy configs...
        </Text>
      </Box>
    );
  }

  if (status === 'error' && errorMessage) {
    return <Text color="red">Error: {errorMessage}</Text>;
  }

  if (status === 'done') {
    return (
      <Static items={[{ key: 'proxy-configs' }]}>
        {() => (
          <Box key="proxy-configs" flexDirection="column">
            <Text color="green">Proxy Configs:</Text>
            <Text>
              Showing {tableData.length} items | Page {options.page} | Total Pages: {totalCount}
            </Text>
            {tableData.length === 0 ? (
              <Text>No proxy configs found.</Text>
            ) : (
              <TableComponent data={tableData} headers={headers} headersHexColor="#89CFF0" />
            )}
          </Box>
        )}
      </Static>
    );
  }

  return null;
}
