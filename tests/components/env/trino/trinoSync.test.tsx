import { cleanup, render } from 'ink-testing-library';
import { afterEach, expect, it, vi } from 'vitest';
import TrinoComponent from '#src/components/env/trino/TrinoComponent.js';
import type { components } from '#src/lib/api/v1.js';

const originalExitCode = process.exitCode;

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  process.exitCode = originalExitCode;
});

it('fails without reporting success when Trino rejects the schema query', async () => {
  vi.stubGlobal('fetch', () => Promise.resolve(new Response(null, { status: 403 })));
  const { lastFrame } = render(<TrinoComponent url="http://trino.test" user="reader" />);
  await vi.waitFor(() => {
    expect(lastFrame()).toContain('Trino query failed: 403');
  });
  expect(lastFrame()).not.toContain('successfully synced');
  expect(process.exitCode).toBe(1);
});

it.each([false, true])(
  'syncs the displayed Trino schema with column resources %s',
  async enabled => {
    const writes: components['schemas']['ResourceCreate'][] = [];
    let columnReads = 0;
    vi.stubGlobal('fetch', async (input: RequestInfo | URL, init?: RequestInit) => {
      const request = new Request(input, init);
      const { pathname } = new URL(request.url);
      if (pathname === '/v1/statement') {
        const sql = await request.text();
        if (sql === 'SHOW CATALOGS') return Response.json({ data: [['lake']] });
        if (sql === 'SHOW SCHEMAS FROM lake') return Response.json({ data: [['sales']] });
        if (sql.includes('lake.information_schema.tables')) {
          return Response.json({
            data: [
              ['orders', 'BASE TABLE'],
              ['pending_orders', 'VIEW'],
              ['monthly_report', 'MATERIALIZED VIEW'],
            ],
          });
        }
        if (sql === 'SHOW COLUMNS FROM lake.sales.orders') {
          columnReads++;
          return Response.json({ data: [['amount', 'bigint', '', '']] });
        }
        return Response.json({ data: [] });
      }
      if (pathname.endsWith('/resources')) {
        if (request.method === 'GET') return Response.json([]);
        if (request.method === 'POST') {
          writes.push(await request.json());
          return Response.json({});
        }
      }
      throw new Error('Unexpected HTTP request');
    });

    const options = enabled ? { createColumnResources: true } : {};
    const { lastFrame } = render(
      <TrinoComponent url="http://trino.test" user="reader" {...options} />,
    );
    await vi.waitFor(() => {
      expect(lastFrame()).toContain('Trino schema successfully synced');
    });

    const table = writes.find(resource => resource.key === 'trino_table_lake_sales_orders');
    expect(table?.attributes).toMatchObject({ amount: { type: 'number' } });
    const columns = writes.filter(resource => resource.key.startsWith('trino_column_'));
    expect(columns).toHaveLength(enabled ? 1 : 0);
    if (enabled) {
      expect(columns[0]).toMatchObject({
        key: 'trino_column_lake_sales_orders_amount',
        attributes: { parent_table: { description: 'lake.sales.orders' } },
        actions: { SelectFromColumns: {} },
      });
    }
    expect(lastFrame()?.includes('Column: lake.sales.orders.amount')).toBe(enabled);
    const headings = lastFrame()
      ?.split('\n')
      .filter(line => line.endsWith('(1)'));
    expect(headings).toEqual([
      'Catalogs (1)',
      'Schemas (1)',
      'Tables (1)',
      'Views (1)',
      'Materialized Views (1)',
      ...(enabled ? ['Columns (1)'] : []),
      'Systems (1)',
    ]);
    expect(lastFrame()).not.toContain('Others');
    expect(columnReads).toBe(1);
  },
);
