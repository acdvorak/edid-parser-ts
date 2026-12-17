export interface LiposuctionOptions {
  keepEmptyArrays?: boolean;
}

/**
 * Recursively removes nullish values and prunes empty containers.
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
 * // Removes nullish array entries and prunes arrays that become empty.
 * liposuction({ list: [1, null, 2, undefined] });
 * // => { list: [1, 2] }
 *
 * @example
 * // With `keepEmptyArrays`, arrays are kept even when all entries are pruned.
 * liposuction(
 *   { list: [1, null, 2], nested: { values: [undefined] } },
 *   { keepEmptyArrays: true },
 * );
 * // => { list: [1, 2], nested: { values: [] } }
 */
export function liposuction<T extends object>(
  obj: T,
  opts?: LiposuctionOptions,
): T {
  const keepEmptyArrays = opts?.keepEmptyArrays === true;

  const prune = (value: unknown): unknown => {
    if (value == null) {
      return undefined;
    }

    if (Array.isArray(value)) {
      const nextArray: unknown[] = [];
      for (const item of value as readonly unknown[]) {
        const prunedItem = prune(item);
        if (prunedItem !== undefined) {
          nextArray.push(prunedItem);
        }
      }

      return !keepEmptyArrays && nextArray.length === 0 ? undefined : nextArray;
    }

    if (typeof value !== 'object') {
      return value;
    }

    const nextObject: Record<string, unknown> = {};
    let hasChildren = false;
    for (const [key, child] of Object.entries(
      value as Record<string, unknown>,
    )) {
      const prunedChild = prune(child);
      if (prunedChild !== undefined) {
        nextObject[key] = prunedChild;
        hasChildren = true;
      }
    }

    return hasChildren ? nextObject : undefined;
  };

  const pruned = prune(obj);
  if (pruned && typeof pruned === 'object' && !Array.isArray(pruned)) {
    return pruned as T;
  }

  return {} as T;
}
