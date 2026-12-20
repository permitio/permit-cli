import React from 'react';
import { option } from 'pastel';
import zod from 'zod';
import { CodeSampleComponent } from '#src/components/test/code-samples/CodeSampleComponent.js';

export const description =
  'Generate an offline test sample. Set PERMIT_API_KEY when running the generated test.';

export const options = zod.object({
  framework: zod
    .enum(['jest', 'pytest', 'vitest'])
    .describe(option({ description: 'Test framework for the generated sample.' })),
  configPath: zod
    .string()
    .optional()
    .default('authz-test.json')
    .describe(option({ description: 'Path to the policy snapshot used by the test.' })),
  path: zod
    .string()
    .optional()
    .describe(option({ description: 'Save the test to this file instead of printing it.' })),
  pdpUrl: zod
    .string()
    .optional()
    .default('http://localhost:7766')
    .describe(option({ description: 'PDP URL used by the generated test.' })),
});

interface Props {
  readonly options: zod.infer<typeof options>;
}

export default function CodeSample({ options: args }: Props) {
  return <CodeSampleComponent {...args} />;
}
