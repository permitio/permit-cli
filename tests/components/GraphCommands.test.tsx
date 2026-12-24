import React from 'react';
import { render } from 'ink-testing-library';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { saveHTMLGraph } from '#src/components/HtmlGraphSaver.js';
import Graph from '#src/components/GraphCommands.js';
import { useAuth } from '#src/components/AuthProvider.js';
import { useProjectAPI } from '#src/hooks/useProjectAPI.js';
import { useEnvironmentApi } from '#src/hooks/useEnvironmentApi.js';
import { useGraphDataApi } from '#src/hooks/useGraphDataApi.js';

vi.mock('#src/components/HtmlGraphSaver.js', () => ({ saveHTMLGraph: vi.fn() }));
vi.mock('#src/components/AuthProvider.js', () => ({
  useAuth: vi.fn(),
}));

vi.mock('#src/hooks/useProjectAPI.js', () => ({
  useProjectAPI: vi.fn(),
}));

vi.mock('#src/hooks/useEnvironmentApi.js', () => ({
  useEnvironmentApi: vi.fn(),
}));

vi.mock('#src/hooks/useGraphDataApi.js', () => ({
  useGraphDataApi: vi.fn(),
}));

// Helper function: Waits for the rendered output to meet a condition.
const waitForOutput = async (
  instance: any,
  condition: (output: string) => boolean,
  timeout = 5000,
) => {
  const start = Date.now();
  while (Date.now() - start < timeout) {
    const output = instance.lastFrame() || '';
    if (condition(output)) return output;
    await new Promise(resolve => {
      setTimeout(resolve, 50);
    });
  }
  throw new Error('Timeout waiting for output');
};

const originalExitCode = process.exitCode;
afterEach(() => {
  process.exitCode = originalExitCode;
});

describe('Graph component', () => {
  beforeEach(() => {
    vi.resetAllMocks();
  });
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('should show message if no graph data is present', async () => {
    // Provide complete scope in the useAuth mock.
    (useAuth as any).mockReturnValue({
      authToken: 'token',
      loading: false,
      error: null,
      scope: { project_id: '1', environment_id: '1' },
    });
    // These mocks are not used anymore by the Graph component now, but you can keep them
    (useProjectAPI as any).mockReturnValue({
      getProjects: vi.fn().mockResolvedValue({
        data: [{ name: 'Project 1', id: '1' }],
        error: null,
      }),
    });
    (useEnvironmentApi as any).mockReturnValue({
      getEnvironments: vi.fn().mockResolvedValue({
        data: [{ name: 'Env 1', id: '1' }],
        error: null,
      }),
    });
    (useGraphDataApi as any).mockReturnValue({
      fetchGraphData: vi.fn().mockResolvedValue({
        data: { nodes: [] },
        error: null,
      }),
    });
    const { lastFrame } = render(<Graph />);
    await waitForOutput({ lastFrame }, out =>
      out.includes('Environment does not contain any data'),
    );
    expect(lastFrame()).toContain('Environment does not contain any data');
  });

  it('reports a failed fetch with a nonzero exit', async () => {
    vi.mocked(useAuth).mockReturnValue({
      authToken: 'mock',
      loading: false,
      scope: { organization_id: 'org', project_id: 'p', environment_id: 'e' },
    });
    vi.mocked(useGraphDataApi).mockReturnValue({
      fetchGraphData: vi.fn().mockResolvedValue({ data: null, error: 'Failed to fetch data.' }),
    });
    const { lastFrame } = render(<Graph />);
    await vi.waitFor(() => expect(lastFrame()).toContain('Failed to fetch data'));
    await vi.waitFor(() => expect(process.exitCode).toBe(1));
  });

  it('identifies local file errors without reporting a network failure', async () => {
    vi.mocked(useAuth).mockReturnValue({
      authToken: 'mock',
      loading: false,
      scope: { organization_id: 'org', project_id: 'p', environment_id: 'e' },
    });
    vi.mocked(useGraphDataApi).mockReturnValue({
      fetchGraphData: vi
        .fn()
        .mockResolvedValue({ data: { nodes: [{ id: 'node1' }], edges: [] }, error: null }),
    });
    vi.mocked(saveHTMLGraph).mockRejectedValueOnce(new Error('EACCES'));
    const { lastFrame, frames } = render(<Graph />);
    await vi.waitFor(() => expect(lastFrame()).toContain('Could not save permit-graph.html'));
    expect(frames.join('')).not.toContain('saved as HTML');
    await vi.waitFor(() => expect(process.exitCode).toBe(1));
  });

  it('should show success message when graph is generated', async () => {
    (useAuth as any).mockReturnValue({
      authToken: 'token',
      loading: false,
      error: null,
      scope: { project_id: '1', environment_id: '1' },
    });
    (useProjectAPI as any).mockReturnValue({
      getProjects: vi.fn().mockResolvedValue({
        data: [{ name: 'Project 1', id: '1' }],
        error: null,
      }),
    });
    (useEnvironmentApi as any).mockReturnValue({
      getEnvironments: vi.fn().mockResolvedValue({
        data: [{ name: 'Env 1', id: '1' }],
        error: null,
      }),
    });
    (useGraphDataApi as any).mockReturnValue({
      fetchGraphData: vi.fn().mockResolvedValue({
        data: { nodes: [{ id: 'node1' }], edges: [] },
        error: null,
      }),
    });
    const { lastFrame } = render(<Graph />);
    await waitForOutput({ lastFrame }, out =>
      out.includes('Graph generated successfully and saved as HTML!'),
    );
    expect(lastFrame()).toContain('Graph generated successfully and saved as HTML!');
  });
});
