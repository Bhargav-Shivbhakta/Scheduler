import { unitTermPath } from '../identity';
import type { UnitTermDoc } from '../identity';
import { ImportError } from './errors';
import type { ImportScope } from './ports';

/**
 * A roster is not committed until the unit has set the date worker access ends for the term
 * (P-49 (1)). Nothing is defaulted here (checklist 2): the unit admin confirms the date on the
 * term setup screen. Identity checks again when it writes each worker's window.
 */
// @rule R-ACC-031
export async function requireAccessEnd(
  s: ImportScope,
  at: { readonly orgId: string; readonly unitId: string },
  termId: string,
): Promise<void> {
  const doc = await s.tx.get<UnitTermDoc>(unitTermPath(at.orgId, at.unitId, termId));
  if (typeof doc?.workerAccessEndsOn !== 'string')
    throw new ImportError(
      'ACCESS_END_UNSET',
      'Set the date worker access ends for this term before you commit the roster.',
    );
}
