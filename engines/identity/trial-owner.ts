import { personPath } from './paths';
import type { IdentityDeps } from './ports';
import { TrialRefusal } from './trial-errors';
import { emailHmac } from './trial-email';
import type { PersonDoc, Role } from './types';

export const PLATFORM_OWNERS_PATH = 'system/platformOwners';

/** A fixed public string; its HMAC under the pepper proves the pepper is the one the list used (P-67). */
export const CANARY_INPUT = 'quarters-pepper-canary-v1';

export function pepperCanary(pepper: string): string {
  return emailHmac(pepper, CANARY_INPUT);
}

/** The line ops alerts watch for: the owner list cannot be trusted, so grants are refused. */
export const OWNER_LIST_ALERT = 'OWNER_LIST_UNHEALTHY';

/**
 * Fails closed unless the owner list exists and its canary matches the HMAC of the fixed string
 * under this server's pepper. A rotated or wrong pepper would make every stored HMAC miss the
 * owner silently; the canary turns that into a refusal and an ops alert (R-ACC-027).
 */
// @rule R-ACC-027
export async function requireOwnerListHealthy(deps: IdentityDeps, pepper: unknown): Promise<void> {
  const doc = await deps.tx.get<{ testerEmailHmacs?: unknown; pepperCanary?: unknown }>(
    PLATFORM_OWNERS_PATH,
  );
  const listed = Array.isArray(doc?.testerEmailHmacs) && doc.testerEmailHmacs.length > 0;
  const ok = listed && typeof pepper === 'string' && doc?.pepperCanary === safeCanary(pepper);
  if (ok) return;
  console.error(OWNER_LIST_ALERT);
  throw new TrialRefusal('OWNER_CHECK_UNAVAILABLE');
}

function safeCanary(pepper: string): string | undefined {
  try {
    return pepperCanary(pepper);
  } catch {
    return undefined;
  }
}

/**
 * The platform owner may take part only as a `worker` (P-67): never `host`, `unit_admin` or
 * organization admin, in any organization. `system/platformOwners.testerEmailHmacs` lists the
 * HMAC of each owner's own SDSU address (set by the bootstrap, never the address). When the list
 * is empty or missing, or its canary does not match the pepper, the check fails closed: every
 * grant other than `worker` is refused in every organization until the bootstrap has written it
 * (L17-1, R-ACC-023, R-ACC-027). With the pepper missing it is refused too.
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
  await requireOwnerListHealthy(deps, deps.ownerPepper);
  const owners = await deps.tx.get<{ testerEmailHmacs?: unknown }>(PLATFORM_OWNERS_PATH);
  const hmacs = Array.isArray(owners?.testerEmailHmacs) ? owners.testerEmailHmacs : [];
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
