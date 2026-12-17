import { isIdentityError } from '@scheduler/engine-identity';
import type { AccessChanged } from '@scheduler/engine-identity';
import { releaseAllForPerson } from '@scheduler/engine-booking';
import { eventKey, parseUnitPath, queueNotice } from './access-queue';
import type { AccessRuntimes } from './access-handlers';

/**
 * Frees the shifts from the new end on, then tells the worker the new date and how many shifts
 * were released. When a release fails the worker still gets the date (`count: 'pending'` picks the `pending` wording of
 * `access_endedEarly`, Legal LB-4: it never reads as a longer access), and the close at the end releases whatever is left (R-ACC-035).
 */
export async function releaseAndTell(
  rt: AccessRuntimes,
  orgId: string,
  unitPath: string,
  c: AccessChanged,
): Promise<void> {
  const unitId = parseUnitPath(unitPath).unitId;
  let count: number | null = null;
  try {
    const from = { fromMs: Date.parse(c.releaseFrom ?? c.endsAt) };
    const out = await releaseAllForPerson(
      `orgs/${orgId}/people/${c.personId}`,
      unitPath,
      rt.booking,
      undefined,
      from,
    );
    count = out.released;
  } catch (error) {
    console.error('access end: release failed', {
      unitId,
      code: isIdentityError(error) ? error.code : 'ERROR',
    });
  }
  await rt.identity.transact(async (deps) => {
    const key = eventKey('early', unitId, c.version);
    const base = { key, recipientId: c.personId, unitId };
    if (count === null)
      await queueNotice(deps, orgId, { kind: 'access_endedEarly', ...base, count: 'pending' });
    else await queueNotice(deps, orgId, { kind: 'access_endedEarly', ...base, count });
  });
}
