/** One person's stored name data, as the people document holds it. */
export interface NameSource {
  readonly personId: string;
  readonly displayName: unknown;
  readonly removed: unknown;
}

const fallback = (id: string, n: number): string => `ISA ${id.slice(-n)}`;

const usable = (v: unknown): v is string =>
  typeof v === 'string' && v.trim() !== '' && v.length <= 80 && !v.includes('@');

/**
 * What a host sees for each person (Legal L18-7, L19-13): the stored name; with none, or one with
 * an `@` in it (an email must never show), "ISA " plus the last 4 characters of the internal
 * random person ID, and 6 when two fallbacks in the same answer would read the same. A removed
 * trial tester shows "Removed tester". Never derived from an email or a university ID.
 */
// @rule R-API-058
export function displayNames(people: readonly NameSource[]): Map<string, string> {
  const shown = new Map<string, string>();
  for (const p of people) {
    if (p.removed === true) shown.set(p.personId, 'Removed tester');
    else
      shown.set(p.personId, usable(p.displayName) ? p.displayName.trim() : fallback(p.personId, 4));
  }
  const counts = new Map<string, number>();
  for (const name of shown.values()) counts.set(name, (counts.get(name) ?? 0) + 1);
  for (const [id, name] of shown)
    if ((counts.get(name) ?? 0) > 1 && name.startsWith('ISA ')) shown.set(id, fallback(id, 6));
  return shown;
}
