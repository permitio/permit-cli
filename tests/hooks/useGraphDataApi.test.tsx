import React from 'react';
import { render } from 'ink-testing-library';
import { Text } from 'ink';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useGraphDataApi } from '#src/hooks/useGraphDataApi.js';
import useClient from '#src/hooks/useClient.js';

// Mock useClient to return a fake client for API calls.
vi.mock('#src/hooks/useClient', () => ({
  default: vi.fn(),
}));

describe('useGraphDataApi hook', () => {
  let fakeClient: { GET: ReturnType<typeof vi.fn> };

  beforeEach(() => {
    vi.clearAllMocks();
    fakeClient = {
      GET: vi.fn(),
    };

    (useClient as any).mockReturnValue({
      authenticatedApiClient: () => fakeClient,
    });
  });

  async function loadGraph() {
    type Result = Awaited<ReturnType<ReturnType<typeof useGraphDataApi>['fetchGraphData']>>;
    const complete = vi.fn<(result: Result) => void>();
    function Load() {
      const { fetchGraphData } = useGraphDataApi();
      React.useEffect(() => {
        void fetchGraphData('p', 'e').then(complete);
      }, []);
      return null;
    }
    render(<Load />);
    await vi.waitFor(() => expect(complete).toHaveBeenCalledOnce());

    const [result] = complete.mock.calls[0]!;
    return result;
  }

  it.each([
    { data: [], total_count: 1 },
    { data: [{ id: 'duplicate' }, { id: 'duplicate' }], total_count: 2 },
    { data: null, total_count: 0 },
    { data: [{ id: 'orphan' }], total_count: 0 },
  ])('rejects incomplete or malformed resource pages (%j)', async data => {
    fakeClient.GET.mockResolvedValueOnce({ data });
    const result = await loadGraph();
    expect(result.data).toBeNull();
    expect(result.error).toContain('Failed to fetch');
    expect(fakeClient.GET).toHaveBeenCalledOnce();
  });

  it('does not accept a continuation that dropped its page metadata', async () => {
    fakeClient.GET.mockResolvedValueOnce({ data: { data: [{ id: 'a' }], total_count: 2 } })
      .mockResolvedValueOnce({ data: [{ id: 'b' }] })
      .mockResolvedValueOnce({ data: [] });
    const result = await loadGraph();
    expect(result.data).toBeNull();
    expect(fakeClient.GET).toHaveBeenCalledTimes(2);
  });

  it('uses every page and resolves grants and relationships within their tenant', async () => {
    const instance = { resource: 'doc', resource_id: 'docs', key: '42', relationships: [] };
    const north = { ...instance, tenant: 'north', id: 'north-id' };
    const south = { ...instance, tenant: 'south', id: 'south-id' };
    const folder = {
      resource: 'folder',
      resource_id: 'folders',
      key: 'x',
      tenant: 'north',
      id: 'folder-id',
      relationships: [{ subject: 'folder:x', relation: 'parent', object: 'doc:42' }],
    };
    const user = {
      key: 'reader',
      associated_tenants: [
        {
          tenant: 'north',
          resource_instance_roles: [{ resource: 'doc', resource_instance: '42', role: 'owner' }],
        },
      ],
    };
    fakeClient.GET.mockResolvedValueOnce({ data: { data: [north, folder], total_count: 3 } })
      .mockResolvedValueOnce({ data: { data: [south], total_count: 3 } })
      .mockResolvedValueOnce({ data: { data: [user], total_count: 1 } });
    const { data: graph } = await loadGraph();
    expect(graph?.edges.map(edge => edge.data)).toEqual([
      { source: 'folder-id', target: 'north-id', label: 'IS PARENT OF' },
      { source: 'reader', target: 'north-id', label: 'owner' },
    ]);
  });

  it('should return graph data successfully', async () => {
    // Setup fake responses for the two GET calls.
    fakeClient.GET.mockResolvedValueOnce({
      data: [
        {
          resource: 'Resource',
          resource_id: 'r1',
          id: 'r1',
          key: 'k1',
          relationships: [{ subject: 'r1', relation: 'owns', object: 'r2' }],
        },
        {
          resource: 'Resource',
          resource_id: 'r2',
          id: 'r2',
          key: 'k2',
          relationships: [],
        },
      ],
      error: null,
    }).mockResolvedValueOnce({
      data: [
        {
          key: 'user1',
          email: 'user1@example.com',
          associated_tenants: [
            {
              tenant: 'default',
              roles: [],
              status: 'active',
              resource_instance_roles: [
                {
                  resource_instance: 'r1',
                  resource: 'Resource',
                  role: 'admin',
                },
              ],
            },
          ],
        },
      ],
      error: null,
    });

    const TestComponent = () => {
      const { fetchGraphData } = useGraphDataApi();
      const [result, setResult] = React.useState<string | null>(null);

      React.useEffect(() => {
        fetchGraphData('proj1', 'env1').then(res => {
          if (res.error) {
            setResult(res.error);
          } else {
            setResult('Graph data loaded');
          }
        });
      }, []);

      return <Text>{result}</Text>;
    };

    const { lastFrame } = render(<TestComponent />);
    await vi.waitFor(() => {
      expect(lastFrame()).toBe('Graph data loaded');
    });
  });

  it('should handle error in resource instances fetch', async () => {
    fakeClient.GET.mockResolvedValueOnce({
      data: null,
      error: 'Failed to fetch data. Check network or auth token.',
    });
    fakeClient.GET.mockResolvedValueOnce({
      data: null,
      error: null,
    });

    const TestComponent = () => {
      const { fetchGraphData } = useGraphDataApi();
      const [result, setResult] = React.useState<string | null>(null);

      React.useEffect(() => {
        fetchGraphData('proj1', 'env1').then(res => {
          if (res.error) {
            setResult(res.error);
          } else {
            setResult('Graph data loaded');
          }
        });
      }, []);

      return <Text>{result}</Text>;
    };

    const { lastFrame } = render(<TestComponent />);
    await vi.waitFor(() => {
      expect(lastFrame()).toBe('Failed to fetch data. Check network or auth token.');
    });
  });

  it('should handle error in user roles fetch', async () => {
    fakeClient.GET.mockResolvedValueOnce({
      data: [
        {
          resource: 'Resource',
          resource_id: 'r1',
          id: 'r1',
          key: 'k1',
          relationships: [],
        },
      ],
      error: null,
    });
    fakeClient.GET.mockResolvedValueOnce({
      data: null,
      error: 'Failed to fetch data. Check network or auth token.',
    });

    const TestComponent = () => {
      const { fetchGraphData } = useGraphDataApi();
      const [result, setResult] = React.useState<string | null>(null);

      React.useEffect(() => {
        fetchGraphData('proj1', 'env1').then(res => {
          if (res.error) {
            setResult(res.error);
          } else {
            setResult('Graph data loaded');
          }
        });
      }, []);

      return <Text>{result}</Text>;
    };

    const { lastFrame } = render(<TestComponent />);
    await vi.waitFor(() => {
      expect(lastFrame()).toBe('Failed to fetch data. Check network or auth token.');
    });
  });

  it('should handle empty graph data', async () => {
    fakeClient.GET.mockResolvedValueOnce({
      data: [],
      error: null,
    }).mockResolvedValueOnce({
      data: [],
      error: null,
    });

    const TestComponent = () => {
      const { fetchGraphData } = useGraphDataApi();
      const [result, setResult] = React.useState<string | null>(null);

      React.useEffect(() => {
        fetchGraphData('proj1', 'env1').then(res => {
          if (res.error) {
            setResult(res.error);
          } else if (res.data && res.data.nodes.length === 0 && res.data.edges.length === 0) {
            setResult('No graph data');
          } else {
            setResult('Graph data loaded');
          }
        });
      }, []);

      return <Text>{result}</Text>;
    };

    const { lastFrame } = render(<TestComponent />);
    await vi.waitFor(() => {
      expect(lastFrame()).toBe('No graph data');
    });
  });
});
