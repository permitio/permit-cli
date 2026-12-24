import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { formatExample, installationCommand } from '#src/utils/init/utils.js';

describe('Java onboarding example', () => {
  const example = formatExample('example.java', 'read', 'document', {
    userId: 'user123',
    firstName: 'Jane',
    lastName: 'Doe',
  });

  it('answers a denied check with NOT PERMITTED', () => {
    const [allowed, denied] = example.split('} else {');
    expect(allowed).toContain('Jane Doe is PERMITTED to read document!');
    expect(denied).toContain('HttpStatus.FORBIDDEN');
    expect(denied).toContain('Jane Doe is NOT PERMITTED to read document!');
  });

  it('leaves debug mode off', () => {
    expect(example).not.toContain('withDebugMode');
  });

  it('installs an exact SDK version', () => {
    expect(installationCommand.java).toMatch(/'io\.permit:permit-sdk-java:\d+\.\d+\.\d+'/u);
  });
});

describe('C# onboarding example', () => {
  it('installs the SDK versions that the example is compiled with', () => {
    const project = readFileSync('OnboardingExample.csproj', 'utf8');
    const [version] = /(?<=Include="Permit" Version=)"[^"]+"/u.exec(project) ?? [];
    expect(installationCommand.dotnet).toBe(`dotnet add package Permit --version ${version}`);
  });
});
