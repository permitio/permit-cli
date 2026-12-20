import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { resolve } from 'node:path';
import open from 'open';
import { saveHTMLGraph } from '#src/components/HtmlGraphSaver.js';
import * as fs from 'node:fs';

vi.mock('open', () => ({
  default: vi.fn(() => Promise.resolve()),
}));

vi.mock('node:fs', () => ({
  writeFileSync: vi.fn(),
  readFileSync: vi.fn(() => '<!doctype html><html><!-- GRAPH_DATA_PLACEHOLDER --></html>'),
}));

describe('saveHTMLGraph', () => {
  let consoleLogSpy: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    consoleLogSpy = vi.spyOn(console, 'log').mockImplementation(() => {});
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('writes the HTML file and opens it', async () => {
    const dummyGraphData = { nodes: [], edges: [] };
    await saveHTMLGraph(dummyGraphData);

    const expectedPath = resolve(process.cwd(), 'permit-graph.html');

    expect(fs.writeFileSync).toHaveBeenCalledWith(
      expectedPath,
      expect.stringContaining('<!doctype html>'),
      'utf8',
    );

    expect(consoleLogSpy).toHaveBeenCalledWith(`Graph saved as: ${expectedPath}`);

    expect(open).toHaveBeenCalledWith(expectedPath);
  });

  it('can save labels containing markup and substitution text when the browser refuses to open', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    vi.mocked(open).mockRejectedValueOnce(new Error('No browser'));
    const label = 'Folder <archive> $&';
    const graph = { nodes: [{ data: { id: 'id', label } }], edges: [] };
    await saveHTMLGraph(graph);
    const html = String(vi.mocked(fs.writeFileSync).mock.calls.at(-1)?.[1]);
    expect(html).not.toContain('<archive>');
    expect(JSON.parse(html.slice(html.indexOf('{'), html.lastIndexOf('}') + 1))).toEqual(graph);
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('permit-graph.html'));
  });
});
