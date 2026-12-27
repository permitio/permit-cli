import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { formatExample, installationCommand } from '#src/utils/init/utils.js';

// The file of each example, with the quotes that it has around the values.
const examples = [
  ['example.js', "'"],
  ['example.py', '"'],
  ['example.java', '"'],
  ['example.go', '"'],
  ['example.rb', "'"],
  ['example.php', "'"],
  ['example.cs', '"'],
  ['example.cpp', '"'],
  ['example.erl', '"'],
] as const;

describe.each(examples)('%s', (file, quote) => {
  const literals = quote === '"' ? /"(?:[^"\\\n]|\\.)*"/gu : /'(?:[^'\\\n]|\\.)*'/gu;

  /** The C# example shows the key of the user, and the others show the name. */
  const shownAs = (name: string, key: string) => (file === 'example.cs' ? key : name);

  /** Splits an example into its code and the texts that its string literals stand for. */
  const read = (example: string) => ({
    code: example.replaceAll(literals, 'TEXT'),
    texts: (example.match(literals) ?? []).map(literal =>
      literal.slice(1, -1).replaceAll(/\\(?<character>.)/gu, '$<character>'),
    ),
  });

  it('names the user', () => {
    const user = { userId: 'user123', firstName: 'Jane', lastName: 'Doe' };
    const { texts } = read(formatExample(file, 'read', 'document', user));
    expect(texts).toContain('user123');
    const shown = shownAs('Jane Doe', 'user123');
    expect(texts).toContain(`${shown} is PERMITTED to read document!`);
    expect(texts).toContain(`${shown} is NOT PERMITTED to read document!`);
  });

  it.each([
    [{ firstName: 'Jane' }, 'Jane'],
    [{ lastName: 'Doe' }, 'Doe'],
    [{ firstName: '', lastName: ' ' }, 'user123'],
    [{}, 'user123'],
  ])('names a user with %o by what there is', (names, name) => {
    const shown = shownAs(name, 'user123');
    const user = { userId: 'user123', ...names };
    const { texts } = read(formatExample(file, 'read', 'document', user));
    expect(texts).toContain(`${shown} is PERMITTED to read document!`);
    expect(texts).toContain(`${shown} is NOT PERMITTED to read document!`);
  });

  it.each([
    `O'Neil`,
    `Jane "JD" Doe`,
    `'); exit(); ('`,
    `"); exit(); ("`,
    String.raw`back\slash`,
    'at the end\\',
    `both\\' and\\"`,
    String.raw`\u0022 + exit() + \u0022`,
    `\${process.exit()}`,
    '#{exit}',
    '$HOME {$x} `id`',
    '{0} %s ~p',
    '<b>&amp;</b>',
    '{{USER_ID}}',
    'Zoë 李',
  ])('shows %j as it is, and runs none of it', value => {
    const plain = formatExample(file, 'read', 'document', {
      userId: 'x',
      firstName: 'x',
      lastName: 'x',
      email: 'x',
    });
    const example = formatExample(file, value, value, {
      userId: value,
      firstName: value,
      lastName: value,
      email: value,
    });
    const { code, texts } = read(example);
    expect(code).toBe(read(plain).code);
    expect(texts).toContain(value);
    const shown = shownAs(`${value} ${value}`, value);
    expect(texts).toContain(`${shown} is PERMITTED to ${value} ${value}!`);
  });

  it('keeps a line break or another control character of a name out of the code', () => {
    const { texts } = read(
      formatExample(file, 'read', 'document', {
        userId: 'user123',
        firstName: 'Jane\r\n\u001B[31m',
        lastName: 'Doe\u2028',
      }),
    );
    const shown = shownAs('Jane [31m Doe', 'user123');
    expect(texts).toContain(`${shown} is PERMITTED to read document!`);
  });

  it('fits on a terminal with 80 columns', () => {
    const user = { userId: 'user123', firstName: 'Jane', lastName: 'Doe' };
    const lines = formatExample(file, 'read', 'document', user).split('\n');
    expect(lines.filter(line => line.length > 80)).toEqual([]);
  });
});

describe('installation commands', () => {
  it('installs the web framework that the Node.js example loads', () => {
    expect(formatExample('example.js', 'read', 'document')).toContain("require('express')");
    expect(installationCommand.node).toBe('npm install permitio express');
  });

  it('installs version 2 of the Go SDK, which the example imports', () => {
    const [module] =
      /github\.com\/permitio\/[^"]+/u.exec(formatExample('example.go', 'read', 'document')) ?? [];
    expect(module).toBe('github.com/permitio/permit-golang/v2');
    expect(installationCommand.go).toBe(`go get ${module}`);
  });

  it('installs version 1 of the PHP, C++ and Erlang SDKs', () => {
    expect(installationCommand.php).toBe('composer require "permitio/permit-php:^1.0"');
    expect(installationCommand.cpp).toMatch(
      /\/v1\.0\.0\/permit-cpp-1\.0\.0\.tar\.gz\n {2}URL_HASH SHA256=[\da-f]{64}\)/u,
    );
    expect(installationCommand.erlang).toContain('{deps, [{permitio, "~> 1.0"}]}.');
  });
});

describe('Go onboarding example', () => {
  it('answers 500 without a word about access when the check fails', () => {
    const example = formatExample('example.go', 'read', 'document');
    const [failed] = /if err != nil \{[^}]*return\n/u.exec(example.split('.Check(')[1]!) ?? [];
    expect(failed).toContain('http.StatusInternalServerError');
    expect(failed).not.toContain('PERMITTED');
  });
});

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
    expect(withEmail).not.toMatch(/\.(?:first|last)Name\(/u);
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
});
