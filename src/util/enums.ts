/* eslint-disable @typescript-eslint/no-non-null-assertion */

import type { ValueOf } from 'type-fest';

export interface Enum<
  T extends Record<string | number, string | number>,
  K extends keyof T & string = keyof T & string,
  V extends ValueOf<T> & number = ValueOf<T> & number,
> {
  value: V;
  name: K | undefined; // absent if unknown/reserved
}

export function enumOf<TEnum extends Record<string | number, string | number>>(
  e: TEnum,
  int: number,
): Enum<TEnum>;
export function enumOf<TEnum extends Record<string | number, string | number>>(
  e: TEnum,
  int: number | null | undefined,
): Enum<TEnum> | undefined;
export function enumOf<TEnum extends Record<string | number, string | number>>(
  e: TEnum,
  int: number | null | undefined,
): Enum<TEnum> | undefined {
  if (int == null) {
    return undefined;
  }
  const name = e[int] as (keyof TEnum & string) | undefined;
  const value = int as ValueOf<TEnum> & number;
  return { value, name };
}

enum MyEnum {
  foo = 1,
  bar = 2,
  baz = 3,
}

interface Example {
  field: Enum<typeof MyEnum>;
}

// eslint-disable-next-line @typescript-eslint/no-unused-vars
function example(bytes: Uint8Array): Example {
  return {
    field: enumOf(MyEnum, bytes[0]!),
  };
}
