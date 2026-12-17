import { IMPORT_CATEGORY } from './limits';
import type { ImportDeps, ImportHold } from './ports';

/** A hold on `imports` or on every category defers deletion, whoever or whatever it names (fail closed). */
export const held = (holds: readonly ImportHold[]): boolean =>
  holds.some((h) => h.category === undefined || h.category === IMPORT_CATEGORY);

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
