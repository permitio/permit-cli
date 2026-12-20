import { useMemo } from 'react';
import type { components } from '#src/lib/api/v1.js';

export function useParseResources(
  resourceStrings?: string[],
): components['schemas']['ResourceCreate'][] {
  return useMemo(() => {
    if (!resourceStrings || resourceStrings.length === 0) return [];

    try {
      return resourceStrings.map(resource => {
        // Split resource definition into key and attributes
        const [mainPart, attributesPart] = resource.split('@').map(part => part.trim());

        if (!mainPart) {
          throw new Error('Invalid resource format');
        }

        // Split main part into key and name/description
        const [key, name] = mainPart.split(':').map(part => part.trim());

        if (!key) {
          throw new Error(`Invalid resource key in: ${resource}`);
        }

        // Process attributes if they exist
        const attributes = attributesPart
          ? attributesPart.split(',').reduce(
              (acc, attr) => {
                const attrKey = attr.trim();
                if (attrKey) {
                  acc[attrKey] = {} as never;
                }
                return acc;
              },
              {} as Record<string, never>,
            )
          : undefined;

        return {
          key,
          name: name || key,
          ...(name ? { description: name } : {}),
          ...(attributes ? { attributes } : {}),
          actions: {},
        };
      });
    } catch (error) {
      throw new Error(
        `Invalid resource format. Expected ["key:name@attribute1,attribute2"], got ${JSON.stringify(resourceStrings) + error}`,
        { cause: error },
      );
    }
  }, [resourceStrings]);
}
