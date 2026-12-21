import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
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
