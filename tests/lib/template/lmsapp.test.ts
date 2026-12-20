import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { lmsapp } from '#src/lib/env/template/definitions/lmsapp.js';

const reference = z.strictObject({ ref: z.string() });
const comparison = z.union([
  z.strictObject({ equals: z.union([z.string(), reference]) }),
  z.strictObject({ array_contains: reference }),
]);
const conditions = z.strictObject({ allOf: z.array(z.record(z.string(), comparison)).min(1) });

// Only the predicates used by the course policy are supported by these offline examples.
function matches(key: string, values: Record<string, unknown>) {
  const set = lmsapp.sets.find(item => item.key === key);
  const { allOf } = conditions.parse(set?.conditions);
  return allOf.every(clause =>
    Object.entries(clause).every(([field, check]) => {
      const value = values[field];
      if ('array_contains' in check) {
        return Array.isArray(value) && value.includes(values[check.array_contains.ref]);
      }
      const expected = typeof check.equals === 'string' ? check.equals : values[check.equals.ref];
      return expected !== undefined && value === expected;
    }),
  );
}

describe('Learning management course policy', () => {
  it.each([
    ['student', 'math', ['student-1'], ['read', 'enroll']],
    ['student', 'math', ['student-2'], ['enroll']],
    ['student', 'math', [], ['enroll']],
    ['student', 'physics', ['student-1'], []],
    ['teacher', 'math', [], ['read', 'create']],
    ['teacher', 'physics', [], []],
    ['admin', 'math', ['student-1'], []],
  ] as const)(
    'permits the expected actions for a %s in %s when enrollment is %j',
    (role, department, students, expected) => {
      const values = {
        'user.id': 'student-1',
        'user.role': role,
        'user.department': department,
        'resource.department': 'math',
        'resource.studentIds': students,
      };
      const permissions = lmsapp.rules
        .filter(rule => matches(rule.user_set, values) && matches(rule.resource_set, values))
        .map(rule => rule.permission);
      expect(permissions.toSorted()).toEqual(expected.map(action => `course:${action}`).toSorted());
      expect(lmsapp.roles).toHaveLength(0);
      expect(lmsapp.resourceRoles).toHaveLength(0);
    },
  );
});
