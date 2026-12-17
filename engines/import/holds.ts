import { ENROLLMENT_CATEGORY, IMPORT_CATEGORY } from './limits';
import type { ImportDeps, ImportHold } from './ports';

/** Hold categories that cover import data: the import files and rows, enrollments and busy blocks. */
const COVERED: ReadonlySet<string> = new Set([IMPORT_CATEGORY, ENROLLMENT_CATEGORY, 'all']);

/**
 * The one test for every deletion path. A hold on `imports`, `enrollment` or `all`, or with no
 * category, defers deletion, whoever or whatever it names (fail closed) (T-61 (5)).
 */
export const held = (holds: readonly ImportHold[]): boolean =>
  holds.some((h) => h.category === undefined || COVERED.has(h.category));

/** True when deletion must wait: a hold applies, or the holds could not be read. */
export async function deletionBlocked(
  deps: ImportDeps,
  r: { readonly orgId: string; readonly unitId: string },
): Promise<boolean> {
  try {
    return held(await deps.holds(r.orgId, r.unitId));
  } catch {
    return true;
  }
}
