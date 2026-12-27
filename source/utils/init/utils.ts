import fs from 'fs';
import path from 'path';
import Handlebars from 'handlebars';

const implementDir = path.join(import.meta.dirname, '../../implement');

/** The examples that have single quotes around the values. Ruby and PHP run code in the others. */
const singleQuoted = new Set(['.js', '.php', '.rb']);

function getFileContent(fileName: string) {
  const filePath = path.join(implementDir, fileName);
  if (!fs.existsSync(filePath)) {
    throw new Error(`File not found: ${filePath}`);
  }
  const content = fs.readFileSync(filePath, 'utf8');
  return content;
}

/** Puts a value on one line, without characters that control a terminal. */
function toLine(value = '') {
  return value.replaceAll(/[\p{Cc}\p{Zl}\p{Zp}]+/gu, ' ').trim();
}

/**
 * Fills in the example of a language.
 *
 * The values can come from the data of the environment. They are escaped for a string of the
 * language, so an example must have quotes around each placeholder.
 */
export function formatExample(
  fileName: string,
  action: string,
  resource: string,
  user?:
    | {
        userId: string;
        email?: string | undefined;
        firstName?: string | undefined;
        lastName?: string | undefined;
      }
    | undefined,
) {
  const template = Handlebars.compile(getFileContent(fileName), { noEscape: true });

  const quote = singleQuoted.has(path.extname(fileName)) ? "'" : '"';
  const escape = (value: string) =>
    value.replaceAll('\\', String.raw`\\`).replaceAll(quote, () => `\\${quote}`);

  const userId = toLine(user?.userId) || 'user123';
  const firstName = toLine(user?.firstName);
  const lastName = toLine(user?.lastName);

  return template({
    ACTIONS: escape(toLine(action)),
    RESOURCES: escape(toLine(resource)),
    USER_ID: escape(userId),
    USER_NAME: escape(toLine(`${firstName} ${lastName}`) || userId),
    EMAIL: escape(toLine(user?.email)),
    FIRST_NAME: escape(firstName),
    LAST_NAME: escape(lastName),
  });
}

export const installationCommand = {
  python: 'pip install permit fastapi "uvicorn[standard]"',
  node: 'npm install permitio express',
  ruby: 'gem install "permit-sdk:~> 1.0" webrick',
  java: `// Add these lines to build.gradle. The SDK needs Java 17 or later.
repositories {
    mavenCentral()
    maven {
        url = uri('https://maven.permit.io')
        content { includeGroup('io.permit') }
    }
}
dependencies {
    implementation 'io.permit:permit-java:3.1.0'
}`,
  dotnet: `dotnet add package Permit --version 2.0.0`,
  go: 'go get github.com/permitio/permit-golang/v2',
  php: 'composer require "permitio/permit-php:^1.0"',
  cpp: `# Save this as CMakeLists.txt. The SDK needs C++17 and libcurl 7.87.0 or later.
cmake_minimum_required(VERSION 3.22...4.4)
project(example LANGUAGES CXX)

include(FetchContent)
FetchContent_Declare(
  Permit
  URL https://github.com/permitio/permit-cpp/releases/download/v1.0.0/permit-cpp-1.0.0.tar.gz
  URL_HASH SHA256=05c84abba1cbea1b75d6620eb6b681904a3ce3700c8e6051019f57c72b2e76e1)
FetchContent_MakeAvailable(Permit)

add_executable(example example.cpp)
target_link_libraries(example PRIVATE Permit::Permit)`,
  erlang: `%% Set this in the rebar.config of your project.
%% The SDK needs Erlang/OTP 27.3.4 or later.
{deps, [{permitio, "~> 1.0"}]}.`,
};
