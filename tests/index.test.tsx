import React from 'react';
import { render } from 'ink-testing-library';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import Index from '#src/commands/index';
import delay from 'delay';

vi.mock('keytar', () => {
  const demoPermitKey = 'permit_key_'.concat('a'.repeat(97));

  const keytar = {
    setPassword: vi.fn().mockResolvedValue(() => demoPermitKey),
    getPassword: vi.fn().mockResolvedValue(() => demoPermitKey),
    deletePassword: vi.fn().mockResolvedValue(demoPermitKey),
  };
  return { ...keytar, default: keytar };
});

const originalVersions = process.versions;
beforeEach(() => {
  vi.resetAllMocks();
  Object.defineProperty(process, 'versions', {
    value: { ...originalVersions },
    writable: true,
  });
});

describe('index file', () => {
  it('the index file should render', async () => {
    const { lastFrame } = render(<Index />);
    await delay(100);
    const finalFrame = lastFrame()?.toString();
    expect(finalFrame).toMatch(/Run this command with --help for more information/u);
    expect(finalFrame).toMatch(
      /You're not logged in. Run `permit login` to activate all CLI features./u,
    );
  });

  describe('Node Version Warnings', () => {
    const testCases = [
      { version: '18.0.0', shouldWarn: true },
      { version: '20.0.0', shouldWarn: true },
      { version: '21.9.9', shouldWarn: false },
      { version: '22.0.0', shouldWarn: false },
      { version: '23.0.0', shouldWarn: false },
    ];

    testCases.forEach(({ version, shouldWarn }) => {
      it(`${shouldWarn ? 'shows' : 'does not show'} warning for Node ${version}`, async () => {
        // Set Node version for this test
        Object.defineProperty(process, 'versions', {
          value: { ...originalVersions, node: version },
          configurable: true,
          writable: true,
        });

        const { lastFrame } = render(<Index />);
        await delay(100);
        const finalFrame = lastFrame()?.toString();

        if (shouldWarn) {
          // Match the exact warning message from the component
          expect(finalFrame).toContain(
            '🚀 Permit CLI is best supported on Node.js v22+, upgrade your Node version to get the best',
          );
          expect(finalFrame).toContain('experience of the tool: https://nodejs.org/en/download');
        } else {
          // Make sure warning is not present for newer versions
          expect(finalFrame).not.toContain('best supported on Node.js v22+');
        }
      });
    });
  });
});
