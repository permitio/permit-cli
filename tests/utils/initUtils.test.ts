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

  // The API refuses an empty address, and the app would not start.
  it('syncs a user without an e-mail without the address', () => {
    expect(example).toContain('UserCreate.builder("user123")');
    expect(example).not.toContain('.email(');
  });

  it('syncs the e-mail of a user who has one', () => {
    const withEmail = formatExample('example.java', 'read', 'document', {
      userId: 'user123',
      email: 'jane@example.com',
    });
    expect(withEmail).toContain(
      'UserCreate.builder("user123")\n                .email("jane@example.com")\n',
    );
  });

  it('uses the client of the artifact it installs', () => {
    expect(example).toContain('import io.permit.client.Permit;');
    expect(example).not.toContain('io.permit.sdk');
  });

  it('installs an exact SDK version from the Permit repository', () => {
    expect(installationCommand.java).toContain('https://maven.permit.io');
    expect(installationCommand.java).toMatch(/'io\.permit:permit-java:\d+\.\d+\.\d+'/u);
  });
});

describe('Ruby onboarding example', () => {
  const example = formatExample('example.rb', 'read', 'document', {
    userId: 'user123',
    firstName: 'Jane',
    lastName: 'Doe',
  });

  it('answers a denied check with NOT PERMITTED', () => {
    const [allowed, denied] = example.split('  else\n');
    expect(allowed).toContain("if permit.check('user123', 'read', 'document')");
    expect(allowed).toContain('res.status = 200');
    expect(allowed).toContain('Jane Doe is PERMITTED to read document!');
    expect(denied).toContain('res.status = 403');
    expect(denied).toContain('Jane Doe is NOT PERMITTED to read document!');
  });

  it('uses the client of the gem version it installs', () => {
    expect(example).toContain("require 'permit-sdk'");
    expect(example).toContain('Permit::Client.new(');
    expect(installationCommand.ruby).toBe('gem install "permit-sdk:~> 1.0" webrick');
  });
});

describe('C# onboarding example', () => {
  const example = formatExample('example.cs', 'read', 'document');

  it('installs the exact SDK version that the example is compiled with', () => {
    const project = readFileSync('OnboardingExample.csproj', 'utf8');
    const [version] = /(?<=Include="Permit" Version=")\d+\.\d+\.\d+(?=")/u.exec(project) ?? [];
    expect(installationCommand.dotnet).toBe(`dotnet add package Permit --version ${version}`);
  });

  it('creates one client for all requests', () => {
    const [start, handler, ...others] = example.split('app.MapGet(');
    expect(others).toEqual([]);
    expect(start).toContain('Permit.FromEnvironment(');
    expect(handler).toContain('permit.CheckAsync(userKey, "read", "document")');
    expect(handler).not.toContain('Permit.FromEnvironment(');
  });

  it('answers a denied check with 403 and a failed one with 503', () => {
    const [allowed, denied, failed] = example.split(/ : Results|catch \(PermitException/u);
    expect(allowed).toContain('Results.Text("user123 is PERMITTED to read document!")');
    expect(denied).toContain('user123 is NOT PERMITTED to read document!');
    expect(denied).toContain('statusCode: 403');
    expect(failed).toContain('statusCode: 503');
  });

  it('fits into the box of the wizard', () => {
    const longest = Math.max(...example.split('\n').map(line => line.length));
    expect(longest).toBeLessThanOrEqual(76);
  });
});
