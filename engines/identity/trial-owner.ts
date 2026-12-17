import { personPath } from './paths';
import type { IdentityDeps } from './ports';
import { TrialRefusal } from './trial-errors';
import { emailHmac } from './trial-email';
import type { PersonDoc, Role } from './types';

export const PLATFORM_OWNERS_PATH = 'system/platformOwners';

/**
 * The platform owner may take part only as a `worker` (P-67): never `host`, `unit_admin` or
 * organization admin, in any organization. `system/platformOwners.testerEmailHmacs` lists the
 * HMAC of each owner's own SDSU address (set by the bootstrap, never the address). When the list
 * is empty or missing the check fails closed: every grant other than `worker` is refused in every
 * organization until the bootstrap has written it (L17-1, R-ACC-023). With the pepper missing it
 * is refused too.
 */
// @rule R-ACC-023
export async function requireNotOwnerRole(
  deps: IdentityDeps,
  orgId: string,
  pid: string,
  role: Role,
  emailLower?: string,
): Promise<void> {
  if (role === 'worker') return;
  const owners = await deps.tx.get<{ testerEmailHmacs?: unknown }>(PLATFORM_OWNERS_PATH);
  const hmacs = Array.isArray(owners?.testerEmailHmacs) ? owners.testerEmailHmacs : [];
  if (hmacs.length === 0) throw new TrialRefusal('OWNER_ONLY_WORKER');
  const person = await deps.tx.get<PersonDoc>(personPath(orgId, pid));
  const email = person?.emailLower ?? emailLower;
  if (email === undefined || deps.ownerPepper === undefined)
    throw new TrialRefusal('OWNER_ONLY_WORKER');
  if (hmacs.includes(emailHmac(deps.ownerPepper, email)))
    throw new TrialRefusal('OWNER_ONLY_WORKER');
}

/** The same check for an address that has no person record yet (the tester admin). */
export async function isOwnerAddress(
  deps: IdentityDeps,
  pepper: string,
  email: string,
): Promise<boolean> {
  const owners = await deps.tx.get<{ testerEmailHmacs?: unknown }>(PLATFORM_OWNERS_PATH);
  const hmacs = Array.isArray(owners?.testerEmailHmacs) ? owners.testerEmailHmacs : [];
  return hmacs.includes(emailHmac(pepper, email));
}
