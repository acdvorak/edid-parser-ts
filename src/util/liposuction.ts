export interface LiposuctionOptions {
  removeEmptyArrays?: boolean;
}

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
