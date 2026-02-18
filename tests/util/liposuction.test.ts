import { describe, expect, it } from 'vitest';

import { liposuction } from '../../src/util/liposuction';

describe('liposuction', () => {
  it('prunes nested empty objects while preserving non-empty siblings', () => {
    const input = { foo: { bar: 1, baz: {} } };

    expect(liposuction(input)).toEqual({ foo: { bar: 1 } });
  });

  it('returns an empty object when all nested values are pruned', () => {
    const input = { foo: { bar: null, baz: {} } };

    expect(liposuction(input)).toEqual({});
  });

  it('keeps empty arrays by default', () => {
    const input = { foo: { bar: 1, baz: [] as unknown[] } };

    expect(liposuction(input)).toEqual({ foo: { bar: 1, baz: [] } });
  });

  it('removes empty arrays when removeEmptyArrays is true', () => {
    const input = { foo: { bar: 1, baz: [] as unknown[] } };

    expect(liposuction(input, { removeEmptyArrays: true })).toEqual({
      foo: { bar: 1 },
    });
  });

  it('removes null and undefined recursively and preserves defined falsy values', () => {
    const input = {
      keepZero: 0,
      keepFalse: false,
      keepEmptyString: '',
      dropNull: null,
      dropUndefined: undefined as undefined | string,
      nested: {
        dropNull: null,
        keepValue: 'x',
        nestedEmpty: {
          dropUndefined: undefined as undefined | number,
        },
      },
    };

    expect(liposuction(input)).toEqual({
      keepZero: 0,
      keepFalse: false,
      keepEmptyString: '',
      nested: {
        keepValue: 'x',
      },
    });
  });

  it('recursively prunes arrays and array elements when removeEmptyArrays is true', () => {
    const input = {
      keep: 'x',
      emptyArray: [] as unknown[],
      nested: {
        values: [
          null,
          undefined,
          {},
          { a: undefined as undefined | number },
          { a: 1 },
          [],
          [null],
          [{ b: 2 }, {}],
        ],
      },
    };

    expect(liposuction(input, { removeEmptyArrays: true })).toEqual({
      keep: 'x',
      nested: {
        values: [{ a: 1 }, [{ b: 2 }]],
      },
    });
  });

  it('prunes parent objects that become empty after array pruning', () => {
    const input = { foo: { bar: [null, undefined] } };

    expect(liposuction(input, { removeEmptyArrays: true })).toEqual({});
  });

  it('does not traverse or change array contents when removeEmptyArrays is false', () => {
    const input = {
      foo: {
        bar: [null, undefined, {}, { baz: null }, { baz: 1 }],
      },
    };

    expect(liposuction(input)).toEqual({
      foo: {
        bar: [null, undefined, {}, { baz: null }, { baz: 1 }],
      },
    });
  });
});
