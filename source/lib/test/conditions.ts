type Scalar = string | number | boolean;
type Values = Map<string, Scalar>;

interface Condition {
  field: string;
  operator: string;
  operand: Scalar | Scalar[] | { ref: string };
}

function scalar(value: unknown): value is Scalar {
  return (
    typeof value === 'string' ||
    typeof value === 'boolean' ||
    (typeof value === 'number' && Number.isFinite(value))
  );
}

function fieldName(value: unknown): string {
  if (
    typeof value !== 'string' ||
    !/^(?:user|resource)\.[\w-]+$/u.test(value) ||
    [
      'user.roles',
      'user.key',
      'user.email',
      'user.first_name',
      'user.last_name',
      'resource.key',
      'resource.type',
      'resource.tenant',
    ].includes(value)
  ) {
    throw new Error(
      `Unsupported attribute "${String(value)}". Use a custom user or resource field.`,
    );
  }
  return value;
}

function parseOperand(operator: string, value: unknown): Condition['operand'] {
  if (
    operator === 'in' &&
    Array.isArray(value) &&
    value.length > 0 &&
    value.every(item => scalar(item))
  ) {
    return value;
  }
  const equality = operator === 'equals' || operator === 'not-equals';
  const numeric = ['less-than', 'greater-than', 'less-than-equals', 'greater-than-equals'];
  if (!equality && !numeric.includes(operator)) {
    throw new Error(`Unsupported condition operator "${operator}".`);
  }
  if (value && typeof value === 'object' && 'ref' in value && Object.keys(value).length === 1) {
    return { ref: fieldName(value.ref) };
  }
  if (scalar(value) && (equality || typeof value === 'number')) return value;
  throw new Error(`Unsupported operand for "${operator}".`);
}

/** Read conjunctions without treating disjunctions or malformed data as unconditional grants. */
export function parseConditions(node: unknown): Condition[] {
  if (!node || typeof node !== 'object' || Array.isArray(node) || Object.keys(node).length === 0) {
    throw new Error('Missing or empty condition expression.');
  }
  const conditions: Condition[] = [];
  for (const [key, value] of Object.entries(node)) {
    if (key === 'allOf' && Array.isArray(value) && value.length > 0) {
      conditions.push(...value.flatMap(item => parseConditions(item)));
    } else {
      const field = fieldName(key);
      if (
        !value ||
        typeof value !== 'object' ||
        Array.isArray(value) ||
        Object.keys(value).length === 0
      ) {
        throw new Error(`Missing predicate for "${field}".`);
      }
      for (const [operator, operand] of Object.entries(value)) {
        conditions.push({ field, operator, operand: parseOperand(operator, operand) });
      }
    }
  }
  return conditions;
}

function different(value: Scalar): Scalar {
  if (typeof value === 'boolean') return !value;
  return typeof value === 'number' ? value + 1 : `other-${value}`;
}

function sample(condition: Condition, value: Scalar): Scalar {
  if (condition.operator === 'not-equals') return different(value);
  if (typeof value === 'number') {
    if (condition.operator === 'greater-than') return value + 1;
    if (condition.operator === 'less-than') return value - 1;
  }
  return value;
}

/** Build one matching request. Reject ambiguous references instead of guessing a result. */
export function matchingValues(conditions: Condition[]): Values {
  const assignments = new Map<string, Condition[]>();
  for (const condition of conditions) {
    const predicates = assignments.get(condition.field);
    if (predicates) predicates.push(condition);
    else assignments.set(condition.field, [condition]);
  }
  const values: Values = new Map();
  const visiting = new Set<string>();
  function resolve(field: string, fallback: Scalar): Scalar {
    const existing = values.get(field);
    if (existing !== undefined) return existing;
    if (visiting.has(field)) throw new Error(`Cyclic condition reference at "${field}".`);
    visiting.add(field);
    const predicates = assignments.get(field) ?? [];
    const candidates = predicates.flatMap(condition => {
      const { operator, operand } = condition;
      if (Array.isArray(operand)) return operand;
      const numeric = operator !== 'equals' && operator !== 'not-equals';
      const value =
        typeof operand === 'object' ? resolve(operand.ref, numeric ? 1 : 'example') : operand;
      return sample(condition, value);
    });
    visiting.delete(field);
    if (predicates.length === 0) candidates.push(fallback);
    for (const candidate of candidates) {
      values.set(field, candidate);
      if (matches(predicates, values)) return candidate;
    }
    throw new Error('Could not satisfy the combined conditions. Check overlapping predicates.');
  }
  for (const field of assignments.keys()) resolve(field, 'example');
  return values;
}

export function matches(conditions: Condition[], values: Values): boolean {
  return conditions.every(({ field, operator, operand }) => {
    const actual = values.get(field);
    if (actual === undefined) return false;
    if (Array.isArray(operand)) return operand.includes(actual);
    const target = typeof operand === 'object' ? values.get(operand.ref) : operand;
    if (target === undefined) return false;
    if (operator === 'equals') return actual === target;
    if (operator === 'not-equals') return actual !== target;
    if (typeof target !== 'number' || typeof actual !== 'number') return false;
    switch (operator) {
      case 'less-than': {
        return actual < target;
      }
      case 'less-than-equals': {
        return actual <= target;
      }
      case 'greater-than': {
        return actual > target;
      }
      case 'greater-than-equals': {
        return actual >= target;
      }
      default: {
        throw new Error(`Unsupported comparison "${operator}".`);
      }
    }
  });
}

/** Change one field so the target grant fails. Other grants may still allow this request. */
export function counterexample(conditions: Condition[], values: Values): Values {
  const [first] = conditions;
  if (!first) return new Map();
  const { field, operator, operand } = first;
  const result = new Map(values);
  if (Array.isArray(operand)) {
    let value = different(operand[0]!);
    while (operand.includes(value) && typeof value === 'string') value = different(value);
    if (operand.includes(value)) result.delete(field);
    else result.set(field, value);
  } else {
    const target = typeof operand === 'object' ? values.get(operand.ref)! : operand;
    if (operator === 'equals') result.set(field, different(target));
    else if (typeof target === 'number' && operator === 'less-than-equals') {
      result.set(field, target + 1);
    } else if (typeof target === 'number' && operator === 'greater-than-equals') {
      result.set(field, target - 1);
    } else result.set(field, target);
  }
  return result;
}
