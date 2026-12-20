import React from 'react';
import { render } from 'ink-testing-library';
import { expect, it, vi } from 'vitest';
import Graph from '#src/commands/graph.js';

vi.mock('#src/hooks/useApiKeyApi.js', () => ({
  useApiKeyApi: () => ({
    validateApiKeyScope: vi.fn().mockResolvedValue({
      valid: true,
      scope: { project_id: 'project', environment_id: 'environment' },
    }),
  }),
}));

const fetchGraphData = vi.fn().mockResolvedValue({ data: { nodes: [], edges: [] } });
vi.mock('#src/hooks/useGraphDataApi.js', () => ({
  useGraphDataApi: () => ({ fetchGraphData }),
}));

it('loads the selected environment and reports an empty graph', async () => {
  const { lastFrame } = render(<Graph options={{ apiKey: 'test-api-key' }} />);
  await vi.waitFor(() => expect(lastFrame()).toContain('Environment does not contain any data'));
  expect(fetchGraphData).toHaveBeenCalledWith('project', 'environment');
});
