import type { Ctx } from '../identity';
import type { CommitInput } from './commit';
import { ImportError } from './errors';
import { ADDITION_COUNT, ADDITION_PERCENT } from './limits';
import type { ImportScope } from './ports';
import { audit } from './trail';
import type { JobDoc } from './types';

export const ATTESTATION_TEXT =
  'This file lists student employees (ISAs) hired by HR for this unit, not students enrolled in a class.';

/** True when a roster commit adds over 25 people, or over half of the current roster. */
export function needsAdditionConfirmation(job: JobDoc): boolean {
  const n = job.additions ?? 0;
  return n > ADDITION_COUNT || n * 100 > job.previousRoster * ADDITION_PERCENT;
}

/**
 * A roster commit makes workers of everyone in the file, so the admin first attests it lists
 * hired student employees, and types the count when it adds many (T-61 (2)). Both are audited.
 */
// @rule R-IMP-013
export async function requireAdditionConfirmation(
  s: ImportScope,
  ctx: Ctx,
  at: { orgId: string; unitId: string; importId: string },
  job: JobDoc,
  input: CommitInput,
): Promise<void> {
  if (job.kind !== 'roster') return;
  if (input.attestStudentEmployees !== true)
    throw new ImportError('ATTESTATION_REQUIRED', ATTESTATION_TEXT);
  const target = `orgs/${at.orgId}/units/${at.unitId}/imports/${at.importId}`;
  const adds = job.additions;
  const typed = needsAdditionConfirmation(job);
  if (typed && input.confirmAdditions !== adds)
    throw new ImportError('ADDITIONS_NOT_CONFIRMED', 'Type the number of people being added.');
  await audit(s, at.orgId, {
    actorId: ctx.pid,
    action: 'import.attested',
    target,
    after: { kind: job.kind, added: adds },
    id: `${at.importId}-attest`,
  });
  if (typed)
    await audit(s, at.orgId, {
      actorId: ctx.pid,
      action: 'import.additionsConfirmed',
      target,
      after: { kind: job.kind, added: adds },
      id: `${at.importId}-adds`,
    });
}
