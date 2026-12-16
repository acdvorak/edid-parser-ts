/* eslint-disable @typescript-eslint/no-non-null-assertion */

import type { LiteralUnion, ValueOf } from 'type-fest';

export type EnumLike = Record<string | number, string | number>;

/**
 * Extract the raw integer values from a `number`-value enum.
 */
export type EnumValues<E extends EnumLike> = Extract<keyof E, number>;

export type NameOf<E extends EnumLike> = keyof E & string;

export interface Enum<
  T extends EnumLike,
  K extends NameOf<T> = NameOf<T>,
  V extends ValueOf<T> & number = ValueOf<T> & number,
> {
  /** Raw numeric code, including values absent from the enum. */
  value: LiteralUnion<V | EnumValues<T>, number>;
  name: K | undefined; // absent if unknown/reserved
}

export function enumOf<TEnum extends EnumLike>(
  e: TEnum,
  int: number,
): Enum<TEnum>;
export function enumOf<TEnum extends EnumLike>(
  e: TEnum,
  int: number | null | undefined,
): Enum<TEnum> | undefined;
export function enumOf<TEnum extends EnumLike>(
  e: TEnum,
  int: number | null | undefined,
): Enum<TEnum> | undefined {
  if (int == null) {
    return undefined;
  }
  const name = e[int] as NameOf<TEnum> | undefined;
  return { value: int, name };
}

enum MyEnum {
  foo = 1,
  bar = 2,
  baz = 3,
}

interface Example {
  field: Enum<typeof MyEnum>;
  other: Enum<typeof MyEnum>;
}

// eslint-disable-next-line @typescript-eslint/no-unused-vars
function example(bytes: Uint8Array): Example {
  return {
    field: enumOf(MyEnum, bytes[0]!),
    other: {
      name: 'bar',
      value: 3,
    },
  };
}
