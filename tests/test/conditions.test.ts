import { describe, expect, it } from 'vitest';
import {
  counterexample,
  matches,
  matchingValues,
  parseConditions,
} from '#src/lib/test/conditions.js';

describe('ABAC test generation', () => {
  it.each([
    { rule: { equals: false }, expected: false },
    { rule: { 'not-equals': true }, expected: false },
    { rule: { 'less-than': 2.5 }, expected: 1.5 },
    { rule: { 'greater-than': -1 }, expected: 0 },
    { rule: { 'greater-than-equals': 50 }, expected: 50 },
    { rule: { 'less-than-equals': 0 }, expected: 0 },
    { rule: { in: ['sales', 'marketing'] }, expected: 'sales' },
    { rule: { in: [1, 2] }, expected: 1 },
  ])('builds a positive and a negative example for $rule', ({ rule, expected }) => {
    const conditions = parseConditions({ 'user.value': rule });
    const values = matchingValues(conditions);
    expect(values.get('user.value')).toBe(expected);
    expect(matches(conditions, values)).toBe(true);
    expect(matches(conditions, counterexample(conditions, values))).toBe(false);
  });

  it('resolves numeric and string references across user and resource values', () => {
    const conditions = parseConditions({
      allOf: [
        { 'user.department': { equals: { ref: 'resource.department' } } },
        { 'resource.department': { equals: 'Finance' } },
        { 'user.limit': { 'greater-than-equals': { ref: 'resource.amount' } } },
        { 'resource.amount': { 'greater-than': 10 } },
      ],
    });
    const values = matchingValues(conditions);
    expect(values.get('user.department')).toBe('Finance');
    expect(values.get('user.limit')).toBe(11);
    expect(matches(conditions, counterexample(conditions, values))).toBe(false);
  });

  it('combines all predicates on a field regardless of their order', () => {
    const predicates = [
      { 'user.department': { in: ['Sales', 'Finance'] } },
      { 'user.department': { 'not-equals': 'Sales' } },
    ];
    for (const allOf of [predicates, predicates.toReversed()]) {
      const conditions = parseConditions({ allOf });
      const values = matchingValues(conditions);
      expect(values.get('user.department')).toBe('Finance');
      expect(matches(conditions, counterexample(conditions, values))).toBe(false);
    }
  });

  it('rejects a cyclic reference even when a later predicate sets the same field', () => {
    const conditions = parseConditions({
      allOf: [
        { 'user.department': { equals: { ref: 'resource.owner' } } },
        { 'user.department': { equals: 'Finance' } },
        { 'resource.owner': { equals: { ref: 'user.department' } } },
      ],
    });
    expect(() => matchingValues(conditions)).toThrow('Cyclic');
  });

  it.each([
    { conditions: { 'user.amount': { 'greater-than': 'five' } }, match: 'Unsupported operand' },
    { conditions: { 'resource.amount': {} }, match: 'Missing predicate' },
    {
      conditions: { 'user.group': { equals: { ref: 'other.field' } } },
      match: 'Unsupported attribute',
    },
    { conditions: { 'user.key': { equals: 'member' } }, match: 'Unsupported attribute' },
    { conditions: { anyOf: [{ 'user.level': { equals: 1 } }] }, match: 'Unsupported' },
    {
      conditions: { 'user.amount': { 'greater-than': 5, 'less-than': 1 } },
      match: 'overlapping predicates',
    },
    {
      conditions: {
        'user.name': { equals: { ref: 'resource.owner' } },
        'resource.owner': { equals: { ref: 'user.name' } },
      },
      match: 'Cyclic',
    },
  ])('rejects unsupported or inconsistent expressions %o', ({ conditions, match }) => {
    expect(() => matchingValues(parseConditions(conditions))).toThrow(match);
  });
});
