import { insensitive } from './strings';

function isStringArray(array: unknown[]): array is string[] {
  return typeof array[0] === 'string';
}

function isNumberArray(array: unknown[]): array is number[] {
  return typeof array[0] === 'number';
}

export function ascending(a: string, b: string): number;
export function ascending(a: number, b: number): number;
export function ascending<T extends string>(list: Iterable<T>): T[];
export function ascending<T extends number>(list: Iterable<T>): T[];
export function ascending(
  a: string | number | Iterable<string> | Iterable<number>,
  b?: string | number,
): number | string[] | number[] {
  if (typeof a === 'string' && typeof b === 'string') {
    return insensitive(a, b);
  } else if (typeof a === 'number' && typeof b === 'number') {
    return a - b;
  } else if (typeof a === 'object') {
    const array = [...a];
    if (isStringArray(array)) {
      return array.sort(ascending);
    } else if (isNumberArray(array)) {
      return array.sort(ascending);
    }
    // Should never happen
    return [];
  } else {
    // Should never happen
    return 0;
  }
}

export function descending(a: string, b: string): number;
export function descending(a: number, b: number): number;
export function descending<T extends string>(list: Iterable<T>): T[];
export function descending<T extends number>(list: Iterable<T>): T[];
export function descending(
  a: string | number | Iterable<string> | Iterable<number>,
  b?: string | number,
): number | string[] | number[] {
  if (typeof a === 'string' && typeof b === 'string') {
    return -1 * insensitive(a, b);
  } else if (typeof a === 'number' && typeof b === 'number') {
    return b - a;
  } else if (typeof a === 'object') {
    const array = [...a];
    if (isStringArray(array)) {
      return array.sort(descending);
    } else if (isNumberArray(array)) {
      return array.sort(descending);
    }
    // Should never happen
    return [];
  } else {
    // Should never happen
    return 0;
  }
}
