import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import open from 'open';

import type { generateGraphData } from '#src/components/GraphDataGenerator.js';

/** Save the interactive graph even when a desktop browser is unavailable. */
export async function saveHTMLGraph(graphData: ReturnType<typeof generateGraphData>) {
  const templatePath = new URL('graph-template/graph-template.html', import.meta.url);
  const html = readFileSync(templatePath, 'utf8').replace('<!-- GRAPH_DATA_PLACEHOLDER -->', () =>
    JSON.stringify(graphData).replaceAll('<', String.raw`\u003c`),
  );
  const path = resolve(process.cwd(), 'permit-graph.html');
  writeFileSync(path, html, 'utf8');
  console.log(`Graph saved as: ${path}`);
  try {
    await open(path);
  } catch {
    console.warn(`Could not launch a browser. Open ${path} manually.`);
  }
}
