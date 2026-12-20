export const generateVitestSample = (pdpUrl?: string, configPath?: string) =>
  javascriptSample('vitest', pdpUrl, configPath);

export const generateJestSample = (pdpUrl?: string, configPath?: string) =>
  javascriptSample('@jest/globals', pdpUrl, configPath);

const javascriptSample = (framework: string, pdpUrl?: string, configPath?: string) =>
  `import { describe, it, expect } from '${framework}';
import { readFileSync } from 'fs';
import { Permit } from 'permitio';

const JSON_PATH = ${JSON.stringify(configPath ?? '<YOUR_JSON_PATH_HERE>')};
const PDP_URL = ${JSON.stringify(pdpUrl ?? '<YOUR_PDP_URL_HERE>')};
const PERMIT_ENV_TOKEN = process.env['PERMIT_API_KEY'];
if (!PERMIT_ENV_TOKEN) throw new Error('Set PERMIT_API_KEY before running these tests.');

const permit = new Permit({
  pdp: PDP_URL,
  token: PERMIT_ENV_TOKEN,
});

// Load expected snapshot
const testCases = JSON.parse(readFileSync(JSON_PATH, 'utf-8')).config;

describe('Permit access checks', () => {
  for (const { user, action, resource, result } of testCases) {
    it(\`should return \${result} for \${JSON.stringify(user)} to \${action} on \${JSON.stringify(resource)}\`, async () => {
      const actual = await permit.check(user, action, resource);
      expect(actual).toBe(result);
    });
  }
});`;

export const generatePytestSample = (pdpUrl?: string, configPath?: string) =>
  `import json
import os
import pytest
from permit import Permit

JSON_PATH = ${JSON.stringify(configPath ?? '<YOUR_JSON_PATH_HERE>')}
PDP_URL = ${JSON.stringify(pdpUrl ?? '<YOUR_PDP_URL_HERE>')}
PERMIT_ENV_TOKEN = os.environ["PERMIT_API_KEY"]

permit = Permit(
    pdp=PDP_URL,
    token=PERMIT_ENV_TOKEN,
)

# Load expected snapshot
with open(JSON_PATH, 'r') as f:
    test_cases = json.load(f)['config']

@pytest.mark.asyncio
@pytest.mark.parametrize("user, action, resource, expected", [
    (tc['user'], tc['action'], tc['resource'], tc['result']) for tc in test_cases
])
async def test_permit_access(user, action, resource, expected):
    actual = await permit.check(user, action, resource)
    assert actual == expected
`;
