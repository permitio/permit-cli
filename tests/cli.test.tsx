import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('pastel', () => ({
  default: vi.fn(
    class PastelApp {
      run = vi.fn().mockResolvedValue(undefined);
    },
  ),
  option: vi.fn(config => config),
}));

import Pastel from 'pastel';

describe('Cli script', () => {
  beforeEach(() => {
    vi.resetModules();
    vi.mocked(Pastel).mockClear();
    vi.stubEnv('PERMIT_REGION', undefined);
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllEnvs();
  });

  it('Should run the pastel app', async () => {
    await import('#src/cli.js');
    expect(Pastel).toHaveBeenCalled();
    const pastelInstance = vi.mocked(Pastel).mock.instances[0];
    expect(pastelInstance.run).toHaveBeenCalled();
  });

  it('Should exit with the retired-region error when PERMIT_REGION=eu', async () => {
    vi.stubEnv('PERMIT_REGION', 'eu');
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.spyOn(process, 'exit').mockImplementation(code => {
      throw new Error(`process.exit(${String(code)})`);
    });
    await expect(import('#src/cli.js')).rejects.toThrow('process.exit(1)');
    const { EU_REGION_RETIRED_MESSAGE } = await import('#src/config.js');
    expect(errorSpy).toHaveBeenCalledWith(EU_REGION_RETIRED_MESSAGE);
    expect(Pastel).not.toHaveBeenCalled();
  });
});
