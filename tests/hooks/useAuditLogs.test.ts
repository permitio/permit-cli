import { afterEach, describe, expect, it, vi } from 'vitest';
import { options } from '#src/commands/test/run/audit.js';
import { createAuditClient } from '#src/lib/auditClient.js';

const args = {
  timeFrame: 12,
  sourcePdp: 'test-pdp',
  users: ['a b', 'other'],
  resources: ['doc:1', 'book'],
  tenant: 'library',
  action: 'read',
  decision: 'deny',
};

async function list(pages: unknown[], maxLogs = 1000) {
  const requests: URL[] = [];
  vi.stubGlobal(
    'fetch',
    vi.fn((request: Request) => {
      const url = new URL(request.url);
      requests.push(url);
      const page = pages[Number(url.searchParams.get('page')) - 1];
      if (!page) throw new Error('Unplanned request');
      return Promise.resolve(page instanceof Response ? page : Response.json(page));
    }),
  );
  const client = await createAuditClient(options.parse({ ...args, maxLogs }), {
    sourceKey: 'source-fixture',
    targetKey: 'target-fixture',
    scope: { organization_id: 'o', project_id: 'p', environment_id: 'e' },
    signal: new AbortController().signal,
  });
  const result = await client.list();
  return { requests, result };
}

afterEach(() => vi.unstubAllGlobals());

describe('audit log pagination', () => {
  const first = { id: 'one' };
  const second = { id: 'two' };
  const third = { id: 'three' };

  it('fetches short pages, preserves filters, and replays each id once', async () => {
    const pages = [
      { data: [first, second], page_count: 2, total_count: 3 },
      { data: [second, third], page_count: 2, total_count: 3 },
    ];
    const { requests, result } = await list(pages);
    expect(requests).toHaveLength(2);
    expect(result).toEqual([first, second, third]);
    for (const [index, { searchParams: params }] of requests.entries()) {
      expect(params.get('page')).toBe(String(index + 1));
      expect(params.get('per_page')).toBe('100');
      expect(params.get('pdp_id')).toBe(args.sourcePdp);
      expect(params.getAll('users')).toEqual(args.users);
      expect(params.getAll('resources')).toEqual(args.resources);
      expect(params.get('action')).toBe(args.action);
      expect(params.get('tenant')).toBe(args.tenant);
      expect(params.get('decision')).toBe('false');
      expect(Number(params.get('timestamp_to')) - Number(params.get('timestamp_from'))).toBe(
        12 * 3600,
      );
      expect(params.get('timestamp_to')).toBe(requests[0]?.searchParams.get('timestamp_to'));
    }
  });

  it('stops at the requested limit without fetching a further page', async () => {
    const { requests, result } = await list([{ data: [first, second], page_count: 3 }], 1);
    expect(requests).toHaveLength(1);
    expect(result).toEqual([first]);
  });

  it('uses the reachable count when total_count exceeds the API window', async () => {
    const { result } = await list([
      { data: [first, second], page_count: 1, total_count: 30, pagination_count: 2 },
    ]);
    expect(result).toEqual([first, second]);
  });

  it('uses page size when pagination metadata is absent', async () => {
    const data = Array.from({ length: 100 }, (_, index) => ({ id: String(index) }));
    const { result } = await list([{ data }, { data: [first] }]);
    expect(result).toHaveLength(101);
  });

  it('accepts a final empty page when there is no advertised count', async () => {
    const data = Array.from({ length: 100 }, (_, index) => ({ id: String(index) }));
    const { result } = await list([{ data }, { data: [] }]);
    expect(result).toEqual(data);
  });

  it('uses total_count even with short pages', async () => {
    const { result } = await list([
      { data: [first], total_count: 2 },
      { data: [second], total_count: 2 },
    ]);
    expect(result).toEqual([first, second]);
  });

  it.each([
    { data: [first], page_count: 2 },
    { data: [] },
    { data: [second], page_count: 2, total_count: 2 },
  ])('does not silently truncate replay when the final page changes', async finalPage => {
    await expect(
      list([{ data: [first], page_count: 2, total_count: 3 }, finalPage]),
    ).rejects.toThrow(/Incomplete audit logs on page 2/u);
  });

  it('stops a cancelled run before posting details to the target', async () => {
    const controller = new AbortController();
    vi.stubGlobal(
      'fetch',
      vi.fn(() => {
        controller.abort();
        return Promise.resolve(
          Response.json({
            ...first,
            user_key: 'reader',
            action: 'read',
            resource_type: 'book',
            decision: true,
          }),
        );
      }),
    );
    const client = await createAuditClient(options.parse(args), {
      sourceKey: 'source-fixture',
      targetKey: 'target-fixture',
      scope: { organization_id: 'o', project_id: 'p', environment_id: 'e' },
      signal: controller.signal,
    });
    await expect(client.compare(first, vi.fn())).rejects.toMatchObject({ name: 'AbortError' });
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it.each([
    { data: [first], page_count: 3 },
    { data: [], page_count: 2, total_count: 2 },
    { data: [{ id: '../invalid' }] },
    { data: null },
    { data: [second], page_count: 'two' },
    new Response(null, { status: 503 }),
  ])('refuses an incomplete or malformed page', async page => {
    await expect(list([{ data: [first], page_count: 3 }, page])).rejects.toThrow(/page 2/u);
  });
});
