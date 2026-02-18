function isObjectLike(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function walkAndNuke(value: unknown, seen: WeakSet<object>): void {
  if (!isObjectLike(value)) {
    return;
  }

  if (seen.has(value)) {
    return;
  }
  seen.add(value);

  for (const key of Object.keys(value)) {
    const propertyValue = value[key];

    if (
      /(byte|payload|size|length)/i.test(key) ||
      propertyValue instanceof Uint8Array
    ) {
      // eslint-disable-next-line @typescript-eslint/no-dynamic-delete
      delete value[key];
      continue;
    }

    walkAndNuke(propertyValue, seen);
  }
}

export function nukeBytes(obj: unknown): void {
  walkAndNuke(obj, new WeakSet<object>());
}
