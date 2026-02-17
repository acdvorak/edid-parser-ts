import type { ValueOf } from 'type-fest';

export interface Enum<K extends string, V extends number> {
  value: V;
  name: K | undefined; // absent if unknown/reserved
}

export function enumOf<TEnum extends Record<string | number, string | number>>(
  e: TEnum,
  int: number,
): Enum<keyof TEnum & string, ValueOf<TEnum> & number>;
export function enumOf<TEnum extends Record<string | number, string | number>>(
  e: TEnum,
  int: number | null | undefined,
): Enum<keyof TEnum & string, ValueOf<TEnum> & number> | undefined;
export function enumOf<TEnum extends Record<string | number, string | number>>(
  e: TEnum,
  int: number | null | undefined,
): Enum<keyof TEnum & string, ValueOf<TEnum> & number> | undefined {
  if (int == null) {
    return undefined;
  }
  const name = e[int] as (keyof TEnum & string) | undefined;
  const value = int as ValueOf<TEnum> & number;
  return { value, name };
}
