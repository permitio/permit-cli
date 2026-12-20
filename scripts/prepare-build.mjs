import { cpSync, rmSync } from 'node:fs';

// Pastel discovers commands on disk. A deleted command must not survive a rebuild.
rmSync('dist', { recursive: true, force: true });
for (const folder of [
  'lib/env/export/templates',
  'components/graph-template',
  'implement',
  'templates',
]) {
  cpSync(`source/${folder}`, `dist/${folder}`, { recursive: true });
}
