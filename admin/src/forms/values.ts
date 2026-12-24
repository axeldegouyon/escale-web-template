/** Kinds of fields, and how each one shows and reads its value. */
export type FieldKind =
  | 'text'
  | 'long'
  | 'number'
  | 'money'
  | 'checkbox'
  | 'select'
  | 'checks'
  | 'lines'
  | 'json'
  | 'secret'
  | 'email'
  | 'url'
  | 'color';

const MICROS = 1_000_000;

/** Turns a value of the API into what the control shows. */
export function toInput(kind: FieldKind, value: unknown): unknown {
  switch (kind) {
    case 'checkbox':
      return value === true;
    case 'checks':
      return Array.isArray(value) ? value : [];
    case 'lines':
      return Array.isArray(value) ? value.join('\n') : '';
    case 'json':
      return value === null || value === undefined ? '' : JSON.stringify(value, null, 2);
    case 'money':
      return typeof value === 'number' ? String(value / MICROS) : '';
    case 'secret':
      return '';
    default:
      return value === null || value === undefined ? '' : String(value);
  }
}

/**
 * Turns what the control shows into a value of the API; an empty one is `null`.
 * @throws SyntaxError when a JSON field does not hold JSON.
 */
export function fromInput(kind: FieldKind, input: unknown): unknown {
  switch (kind) {
    case 'checkbox':
    case 'checks':
      return input;
    case 'lines':
      return String(input)
        .split('\n')
        .map((line) => line.trim())
        .filter(Boolean);
    case 'json':
      return String(input).trim() === '' ? null : JSON.parse(String(input));
    case 'number':
      return String(input).trim() === '' ? null : Number(input);
    case 'money':
      return String(input).trim() === '' ? null : Math.round(Number(input) * MICROS);
    default: {
      const text = String(input).trim();
      return text === '' ? null : text;
    }
  }
}

/** One difference between two records. */
export interface Difference {
  path: string;
  before: string;
  after: string;
}

/** Lists the values of a record by their path; a list of simple values stays together. */
function flatten(value: unknown, path = ''): [string, string][] {
  if (Array.isArray(value)) {
    if (value.every((item) => typeof item !== 'object' || item === null)) {
      return [[path, value.join('\n')]];
    }
    return value.flatMap((item, index) => flatten(item, `${path}[${index + 1}]`));
  }
  if (typeof value === 'object' && value !== null) {
    return Object.entries(value).flatMap(([name, item]) =>
      flatten(item, path ? `${path}.${name}` : name),
    );
  }
  return [[path, value === null || value === undefined ? '' : String(value)]];
}

/** Compares two records, value by value. */
export function differences(before: unknown, after: unknown): Difference[] {
  const old = new Map(flatten(before));
  const now = new Map(flatten(after));
  return [...new Set([...old.keys(), ...now.keys()])]
    .map((path) => ({ path, before: old.get(path) ?? '', after: now.get(path) ?? '' }))
    .filter((item) => item.before !== item.after);
}

/** Reads the values of a link the admin agent drafted. @returns null when it is not one. */
export function readProposal(text: string | null): Record<string, unknown> | null {
  if (!text) return null;
  try {
    const binary = atob(text.replaceAll('-', '+').replaceAll('_', '/'));
    const bytes = Uint8Array.from(binary, (character) => character.codePointAt(0)!);
    const value: unknown = JSON.parse(new TextDecoder().decode(bytes));
    return typeof value === 'object' && value !== null && !Array.isArray(value)
      ? (value as Record<string, unknown>)
      : null;
  } catch {
    return null;
  }
}
