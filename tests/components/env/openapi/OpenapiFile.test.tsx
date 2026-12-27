import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { PassThrough } from 'node:stream';
import { render } from 'ink';
import { expect, it, vi } from 'vitest';
import { AuthProvider } from '#src/components/AuthProvider.js';
import OpenapiComponent from '#src/components/env/openapi/OpenapiComponent.js';

it('reports a refused proxy origin with a nonzero exit code when stdin is piped', async () => {
  const folder = mkdtempSync(join(tmpdir(), 'permit-spec-'));
  const spec = join(folder, 'documents.json');
  const previousCode = process.exitCode;
  const stdout = new PassThrough();
  try {
    writeFileSync(
      spec,
      JSON.stringify({
        openapi: '3.0.3',
        info: { title: 'Documents', version: '1.0' },
        servers: [{ url: 'https://api.example:8443' }],
        paths: {
          '/documents': {
            'x-permit-resource': 'document',
            get: { responses: { 200: { description: 'OK' } } },
          },
        },
      }),
    );
    vi.stubGlobal('fetch', (request: Request) => {
      if (new URL(request.url).pathname.endsWith('/proxy_configs/openapi')) {
        return Response.json({
          key: 'openapi',
          name: 'OpenAPI Generated Mappings',
          mapping_rules: [{ url: 'https://api.example/documents', http_method: 'get' }],
        });
      }
      return Response.json(request.method === 'GET' ? [] : {});
    });
    const app = render(
      <AuthProvider skipLogin>
        <OpenapiComponent specFile={spec} />
      </AuthProvider>,
      { stdin: new PassThrough(), stdout, patchConsole: false },
    );
    try {
      // Reading the file and sending all requests can take over a second on a busy machine.
      await vi.waitFor(() => expect(process.exitCode).toBe(1), { timeout: 4000 });
      app.unmount();
      expect(stdout.read()?.toString()).toContain('New proxy origin');
    } finally {
      app.cleanup();
    }
  } finally {
    process.exitCode = previousCode;
    vi.unstubAllGlobals();
    rmSync(folder, { recursive: true, force: true });
  }
});
