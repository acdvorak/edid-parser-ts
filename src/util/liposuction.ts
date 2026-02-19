export interface LiposuctionOptions {
  removeEmptyArrays?: boolean;
}

/**
 * Recursively removes nullish values (and optionally empty arrays) from objects.
 *
 * @example
 * // Removes null and undefined object properties.
 * liposuction({ a: 1, b: null, c: undefined });
 * // => { a: 1 }
 *
 * @example
 * // Recursively prunes nested objects that become empty.
 * liposuction({ a: { b: null }, c: { d: 2 } });
 * // => { c: { d: 2 } }
 *
 * @example
 * // Keeps arrays as-is by default, including nullish entries.
 * liposuction({ list: [1, null, 2, undefined] });
 * // => { list: [1, null, 2, undefined] }
 *
 * @example
 * // With removeEmptyArrays, array items are pruned and empty arrays are removed.
 * liposuction({ list: [1, null, 2], nested: { values: [null] } }, { removeEmptyArrays: true });
 * // => { list: [1, 2] }
 */
export function liposuction<T extends object>(
  obj: T,
  opts?: LiposuctionOptions,
): T {
  const removeEmptyArrays = opts?.removeEmptyArrays === true;

  const prune = (value: unknown): unknown => {
    if (value == null) {
      return undefined;
    }

    if (Array.isArray(value)) {
      if (!removeEmptyArrays) {
        return value;
      }

      const nextArray: unknown[] = [];
      for (const item of value as readonly unknown[]) {
        const prunedItem = prune(item);
        if (prunedItem !== undefined) {
          nextArray.push(prunedItem);
        }
      }

      return nextArray.length === 0 ? undefined : nextArray;
    }

    if (typeof value !== 'object') {
      return value;
    }

    const nextObject: Record<string, unknown> = {};
    for (const [key, child] of Object.entries(
      value as Record<string, unknown>,
    )) {
      const prunedChild = prune(child);
      if (prunedChild !== undefined) {
        nextObject[key] = prunedChild;
      }
    }

    return Object.keys(nextObject).length === 0 ? undefined : nextObject;
  };

  const pruned = prune(obj);
  if (pruned && typeof pruned === 'object' && !Array.isArray(pruned)) {
    return pruned as T;
  }

  return {} as T;
}
