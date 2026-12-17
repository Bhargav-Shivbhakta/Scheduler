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
 * is empty nothing is checked; when it is not and the pepper is missing the grant is refused.
 */
// @rule R-ACC-021
export async function requireNotOwnerRole(
  deps: IdentityDeps,
  orgId: string,
  pid: string,
  role: Role,
): Promise<void> {
  if (role === 'worker') return;
  const owners = await deps.tx.get<{ testerEmailHmacs?: unknown }>(PLATFORM_OWNERS_PATH);
  const hmacs = Array.isArray(owners?.testerEmailHmacs) ? owners.testerEmailHmacs : [];
  if (hmacs.length === 0) return;
  const person = await deps.tx.get<PersonDoc>(personPath(orgId, pid));
  if (!person || deps.ownerPepper === undefined) throw new TrialRefusal('OWNER_ONLY_WORKER');
  if (hmacs.includes(emailHmac(deps.ownerPepper, person.emailLower)))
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
