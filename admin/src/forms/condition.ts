import type { Schemas } from '@escale/sdk';

export type Condition = Schemas['Condition'];
type Comparison = Extract<Condition, { left: unknown }>;
export type Operator = Comparison['op'];

/** A condition a person can edit field by field. */
export interface SimpleCondition {
  fact: string;
  op: Operator;
  value: string;
}

/** Reads a condition as one comparison of a fact with a value. @returns null when it is more. */
export function simpleOf(condition: Condition): SimpleCondition | null {
  if (!('left' in condition) || !('fact' in condition.left)) return null;
  const { left, op, right } = condition;
  if (right && !('value' in right)) return null;
  const value = right?.value;
  return {
    fact: left.fact,
    op,
    value: value === undefined ? '' : typeof value === 'string' ? value : JSON.stringify(value),
  };
}

/** Builds a condition. A number, a boolean or a list is written as in JSON. */
export function conditionOf({ fact, op, value }: SimpleCondition): Condition {
  const left = { fact: fact.trim() };
  return op === 'exists' ? { op, left } : { op, left, right: { value: parseValue(value) } };
}

function parseValue(text: string): unknown {
  try {
    return JSON.parse(text) as unknown;
  } catch {
    return text;
  }
}
