import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  resolve: {
    alias: {
      '#tests': fileURLToPath(new URL('tests', import.meta.url)),
      '#src': fileURLToPath(new URL('source', import.meta.url)),
    },
  },
  test: {
    include: ['tests/**/*.test.{ts,tsx}', 'scripts/**/*.test.mjs'],
    maxWorkers: 4,
    setupFiles: ['tests/setup.ts'],
  },
});
