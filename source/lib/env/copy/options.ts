import { option } from 'pastel';
import zod from 'zod';

export const transferOptions = {
  apiKey: zod
    .string()
    .optional()
    .describe(
      option({
        alias: 'k',
        description: 'Project or organization API key',
      }),
    ),
  project: zod
    .string()
    .optional()
    .describe(
      option({
        description: 'Project ID, key or name when using an organization API key',
      }),
    ),
  conflictStrategy: zod
    .enum(['fail', 'overwrite'])
    .default('fail')
    .describe(
      option({
        description: 'How to handle conflicts in an existing environment',
      }),
    ),
  skipUsers: zod
    .boolean()
    .optional()
    .describe(
      option({
        description: 'Skip users, memberships and role assignments during data migration',
      }),
    ),
  skipResources: zod
    .boolean()
    .optional()
    .describe(
      option({
        description: 'Skip resource instances, instance grants and relationships during migration',
      }),
    ),
};
