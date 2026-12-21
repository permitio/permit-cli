#!/usr/bin/env node
import { readFileSync } from 'node:fs';
import Pastel from 'pastel';
import { getRegion, RetiredRegionError } from '#src/config.js';

// Fail fast, before any command runs or any request is made, when
// PERMIT_REGION points at a retired region (e.g. 'eu').
try {
  getRegion();
} catch (error) {
  if (error instanceof RetiredRegionError) {
    console.error(error.message);
    process.exit(1);
  }
  throw error;
}

// Pastel otherwise takes both fields from the caller's nearest package.json.
const manifest = new URL('../package.json', import.meta.url);
const { version, description } = JSON.parse(readFileSync(manifest, 'utf8'));
const app = new Pastel({
  importMeta: import.meta,
  name: 'permit',
  version,
  description,
});

await app.run();
