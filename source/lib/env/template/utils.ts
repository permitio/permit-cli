import { execFile } from 'node:child_process';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { readdirSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';

const templates = fileURLToPath(new URL('../../../templates/', import.meta.url));
const run = promisify(execFile);

export function getFiles(): string[] {
  return readdirSync(templates, { withFileTypes: true })
    .filter(entry => entry.isFile() && entry.name.endsWith('.tf'))
    .map(entry => entry.name.slice(0, -3))
    .toSorted();
}

/**
 * Apply a bundled policy to the selected environment using local Terraform.
 *
 * @param name Template name from the list of bundled files.
 * @param apiKey Environment key for the Permit provider.
 * @returns The first resource and action for the setup wizard.
 */
export async function applyTemplate(name: string, apiKey: string) {
  if (!apiKey) throw new Error('A Permit environment API key is required.');
  if (!getFiles().includes(name)) {
    throw new Error(
      `Unknown template "${name}". Run permit env template list to see available names.`,
    );
  }
  const config = readFileSync(join(templates, `${name}.tf`), 'utf8');
  const resource = config.match(/resource\s+"permitio_resource"\s+"(?<key>[^"]+)"/u)?.groups?.[
    'key'
  ];
  const action = config.match(/actions\s*=\s*\{\s*"(?<key>[^"]+)"/u)?.groups?.['key'];
  if (!resource || !action) {
    throw new Error(`Template "${name}" must define a resource and an action.`);
  }

  const cwd = await mkdtemp(join(tmpdir(), 'permit-'));
  try {
    await writeFile(join(cwd, 'config.tf'), config, { mode: 0o600 });
    await run('terraform', ['init', '-input=false', '-no-color'], { cwd });
    await run('terraform', ['apply', '-input=false', '-auto-approve', '-no-color'], {
      cwd,
      env: { ...process.env, TF_VAR_permit_api_key: apiKey },
    });
    return { resource, action };
  } catch (error) {
    if (error instanceof Error && 'code' in error && error.code === 'ENOENT') {
      throw new Error('Install Terraform and add it to PATH before applying a template.', {
        cause: error,
      });
    }
    const reason = error instanceof Error ? error.message : String(error);
    // oxlint-disable-next-line preserve-caught-error -- Terraform errors can contain the API key.
    throw new Error(`Could not apply "${name}". ${reason.replaceAll(apiKey, '[redacted]')}`);
  } finally {
    await rm(cwd, { recursive: true, force: true });
  }
}
