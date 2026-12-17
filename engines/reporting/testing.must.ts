/** Test helper: a value that must exist; fails the test with a clear message when it does not. */
export function must<T>(value: T | undefined | null): T {
  if (value === undefined || value === null) throw new Error('expected a value');
  return value;
}
