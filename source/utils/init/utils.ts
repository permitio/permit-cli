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
  apiKey: string,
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
    API_KEY: apiKey,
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
  ruby: 'gem install permit-sdk webrick',
  java: `// add this line to install the Permit.io Java SDK in your project
           implementation 'io.permit:permit-sdk-java'`,
  dotnet: `dotnet add package Permit`,
  go: `go get github.com/permitio/permit-golang`,
};
