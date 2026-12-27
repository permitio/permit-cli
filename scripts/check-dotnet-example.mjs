import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdirSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { formatExample } from '#src/utils/init/utils.js';

const example = formatExample('example.cs', 'read', 'document');
assert.doesNotMatch(example, /\{\{/u, 'Unrendered C# onboarding placeholder');
mkdirSync('obj', { recursive: true });
writeFileSync('obj/Example.cs', example);
execFileSync(
  'dotnet',
  [
    'build',
    'OnboardingExample.csproj',
    '-warnaserror',
    '-p:RestoreLockedMode=true',
    '-p:ExampleSource=obj/Example.cs',
  ],
  { stdio: 'inherit' },
);

const apiKey = 'not-a-real-key';
const signal = AbortSignal.timeout(60_000);
const app = spawn('dotnet', ['bin/Debug/net10.0/OnboardingExample.dll'], {
  env: { ...process.env, PERMIT_API_KEY: apiKey },
  stdio: ['ignore', 'pipe', 'pipe'],
});
let log = '';
const record = data => {
  log += data;
};
app.stdout.on('data', record);
app.stderr.on('data', record);

let allow = true;
const pdp = createServer((_request, response) => {
  response.setHeader('Content-Type', 'application/json');
  response.end(JSON.stringify({ allow }));
});

const ask = async () => {
  const response = await fetch('http://localhost:4000/', { signal });
  return `${response.status} ${await response.text()}`;
};

try {
  while (!log.includes('Now listening on')) {
    await once(app.stdout, 'data', { signal });
  }
  assert.equal(await ask(), '503 The permission check failed', 'The PDP is not running');

  pdp.listen(7766, '127.0.0.1');
  await once(pdp, 'listening', { signal });
  assert.equal(await ask(), '200 user123 is PERMITTED to read document!');

  allow = false;
  assert.equal(await ask(), '403 user123 is NOT PERMITTED to read document!');
} finally {
  app.kill();
  pdp.close();
  pdp.closeAllConnections();
  console.log(log);
}
assert.ok(!log.includes(apiKey), 'The example logs the API key');
