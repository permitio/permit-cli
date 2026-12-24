import fs from 'fs';
import path from 'path';
import Handlebars from 'handlebars';

const implementDir = path.join(import.meta.dirname, '../../implement');

function getFileContent(fileName: string) {
  const filePath = path.join(implementDir, fileName);
  if (!fs.existsSync(filePath)) {
    throw new Error(`File not found: ${filePath}`);
  }
  const content = fs.readFileSync(filePath, 'utf8');
  return content;
}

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
  // Get the template content
  const templateContent = getFileContent(fileName);

  // Compile the Handlebars template
  const template = Handlebars.compile(templateContent);

  // Define the context with all variables
  const context = {
    ACTIONS: action,
    RESOURCES: resource,
    USER_ID: user?.userId || 'user123',
    EMAIL: user?.email || '',
    FIRST_NAME: user?.firstName || '',
    LAST_NAME: user?.lastName || '',
  };

  // Render the template with the context
  return template(context);
}

export const installationCommand = {
  python: 'pip install permit fastapi "uvicorn[standard]"',
  node: 'npm install permitio',
  ruby: 'gem install "permit-sdk:~> 1.0" webrick',
  java: `// add these lines to build.gradle to install the Permit.io Java SDK (Java 17 or later)
repositories {
    mavenCentral()
    maven {
        url = uri('https://maven.permit.io')
        content { includeGroup('io.permit') }
    }
}
dependencies {
    implementation 'io.permit:permit-java:3.0.0'
}`,
  dotnet: `dotnet add package Permit --version 2.0.0`,
  go: `go get github.com/permitio/permit-golang`,
};
