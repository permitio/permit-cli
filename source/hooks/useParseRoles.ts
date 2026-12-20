import { useMemo } from 'react';
import type { components } from '#src/lib/api/v1.js';

/**
 * Parses role strings in the format:
 *   "role|resource:action|resource:action" or "role|resource"
 * If availableActions is provided, expands resource-only permissions to all actions.
 */
export function useParseRoles(
  roleStrings?: string[],
  availableActions?: string[],
): components['schemas']['RoleCreate'][] {
  return useMemo(() => {
    if (!roleStrings || roleStrings.length === 0) return [];

    try {
      return roleStrings.map(roleStr => {
        const trimmed = roleStr.trim();
        if (!trimmed) throw new Error('Invalid role format');

        const [roleKey, ...permParts] = trimmed.split('|').map(part => part.trim());
        if (!roleKey || !/^[a-zA-Z][a-zA-Z0-9_-]*$/u.test(roleKey)) {
          throw new Error(`Invalid role key in: ${roleStr}`);
        }
        if (permParts.length === 0) {
          throw new Error(`Role must have at least one resource or resource:action in: ${roleStr}`);
        }

        const permissions: string[] = [];
        for (const perm of permParts) {
          if (!perm) continue;
          const [resource, action] = perm.split(':').map(part => part.trim());
          if (!resource) {
            throw new Error(`Invalid resource in permission: ${perm}`);
          }
          if (action) {
            permissions.push(`${resource}:${action}`);
          } else if (availableActions && availableActions.length > 0) {
            permissions.push(...availableActions.map(a => `${resource}:${a}`));
          } else {
            permissions.push(resource);
          }
        }

        return {
          key: roleKey,
          name: roleKey,
          permissions,
        };
      });
    } catch (error) {
      throw new Error(
        `Invalid role format. Expected ["role|resource:action|resource:action"], got ${JSON.stringify(
          roleStrings,
        )}. ${error instanceof Error ? error.message : error}`,
        { cause: error },
      );
    }
  }, [roleStrings, availableActions]);
}
