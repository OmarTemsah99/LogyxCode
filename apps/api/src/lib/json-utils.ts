/**
 * Recursively sanitizes JSON input data so that it can be safely stored in PostgreSQL via Prisma.
 * Converts `undefined` values inside arrays to `null` and removes `undefined` properties on objects.
 */
export function sanitizeJson<T>(value: T): T {
  if (value === undefined || value === null) return value;
  return JSON.parse(JSON.stringify(value));
}
