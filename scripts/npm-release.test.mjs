import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
import { parse } from 'yaml';
import { alreadyPublished, verifyPublished } from './npm-release.mjs';

const version = '0.4.0';
const archive = Buffer.from('tested archive');
const integrity = `sha512-${createHash('sha512').update(archive).digest('base64')}`;

function registry(overrides = {}) {
  const data = {
    name: '@permitio/cli',
    'dist-tags': { latest: version },
    versions: { [version]: { version, dist: { integrity } } },
    ...overrides,
  };
  return vi.fn().mockResolvedValue(Response.json(data));
}

describe('npm release preflight', () => {
  it('allows a new version only after looking up the scoped package', async () => {
    const request = registry();
    expect(await alreadyPublished('0.5.0', archive, request)).toBe(false);
    expect(request.mock.calls[0][0]).toBe('https://registry.npmjs.org/@permitio%2fcli?write=true');
  });

  it('skips an identical release even when a newer version is latest', async () => {
    const request = registry({
      'dist-tags': { latest: '0.5.0' },
      versions: { [version]: { version, dist: { integrity } }, '0.5.0': { version: '0.5.0' } },
    });
    expect(await alreadyPublished(version, archive, request)).toBe(true);
  });

  it('refuses an existing release with a different integrity hash', async () => {
    await expect(alreadyPublished(version, Buffer.from('other'), registry())).rejects.toThrow(
      'integrity',
    );
  });

  it.each([{}, { latest: 'missing' }])('rejects incomplete tags %j', async tags => {
    await expect(
      alreadyPublished(version, archive, registry({ 'dist-tags': tags })),
    ).rejects.toThrow('Incomplete');
  });

  it('never treats a failed registry read as permission to publish', async () => {
    const request = vi.fn().mockResolvedValue(new Response(null, { status: 404 }));
    await expect(alreadyPublished(version, archive, request)).rejects.toThrow('HTTP 404');
  });
});

function npmError(code) {
  return Object.assign(new Error(code), { stderr: `npm error code ${code}\nnpm error details\n` });
}

function simulation(download) {
  let elapsed = 0;
  return {
    version,
    archive,
    download,
    log: vi.fn(),
    now: () => elapsed,
    wait: vi.fn(ms => {
      elapsed += ms;
    }),
  };
}

describe('npm archive verification', () => {
  it('waits for delayed metadata and a tarball before accepting matching bytes', async () => {
    const download = vi.fn().mockRejectedValueOnce(npmError('ETARGET'));
    const options = simulation(download);
    download.mockImplementation(() => {
      if (options.now() < 375_000) throw npmError('E404');
      return archive;
    });
    await verifyPublished(options);
    expect(options.now()).toBe(375_000);
    expect(options.wait).toHaveBeenCalledWith(15_000);
    expect(options.log).toHaveBeenLastCalledWith(expect.stringContaining('byte for byte'));
  });

  it.each(['E429', 'E503', 'ECONNRESET', 'ETIMEDOUT'])('retries %s', async code => {
    const options = simulation(
      vi.fn().mockRejectedValueOnce(npmError(code)).mockResolvedValue(archive),
    );
    await verifyPublished(options);
    expect(options.wait).toHaveBeenCalledOnce();
  });

  it('reports a download timeout separately from an integrity failure', async () => {
    const options = simulation(vi.fn().mockRejectedValue(npmError('E404')));
    await expect(verifyPublished(options)).rejects.toThrow('within 10 minutes');
    expect(options.now()).toBe(600_000);
    expect(options.download).toHaveBeenLastCalledWith(version, 15_000);
  });

  it('rejects different bytes immediately', async () => {
    const options = simulation(vi.fn().mockResolvedValue(Buffer.from('different')));
    await expect(verifyPublished(options)).rejects.toThrow('differs from the tested archive');
    expect(options.wait).not.toHaveBeenCalled();
  });

  it.each(['EINTEGRITY', 'E403'])('fails on %s without retrying', async code => {
    const options = simulation(vi.fn().mockRejectedValue(npmError(code)));
    await expect(verifyPublished(options)).rejects.toThrow(code);
    expect(options.wait).not.toHaveBeenCalled();
  });
});

it('only publishes missing versions and verifies both new and existing releases', () => {
  const workflow = parse(readFileSync('.github/workflows/npm-publish.yml', 'utf8'));
  const { steps } = workflow.jobs.publish;
  const lookup = steps.findIndex(step => step.id === 'registry');
  const upload = steps.findIndex(step => step.run?.includes('npm publish '));
  const verify = steps.findIndex(step => step.run === 'node scripts/npm-release.mjs verify');
  expect(lookup).toBeGreaterThan(-1);
  expect(steps[lookup].run).toContain('sha256sum --check');
  expect(upload).toBeGreaterThan(lookup);
  expect(steps[upload].if).toBe("steps.registry.outputs.published == 'false'");
  expect(verify).toBeGreaterThan(upload);
  expect(steps[verify].if).toBeUndefined();
  expect(steps[verify]['timeout-minutes']).toBeGreaterThan(10);
});

it('the manual comparison has read access only and cannot publish', () => {
  const workflow = parse(readFileSync('.github/workflows/verify-npm.yml', 'utf8'));
  expect(workflow.permissions).toEqual({ actions: 'read', contents: 'read' });
  expect(Object.keys(workflow.on)).toEqual(['workflow_dispatch']);
  const { verify } = workflow.jobs;
  expect(verify.permissions).toBeUndefined();
  expect(verify.environment).toBeUndefined();
  expect(verify.steps.at(-1).run).toContain('npm-release.mjs" verify');
  expect(JSON.stringify(workflow)).not.toContain('npm publish');
});
