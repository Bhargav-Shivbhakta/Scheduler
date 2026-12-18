import type { Firestore } from 'firebase-admin/firestore';
import type {
  Audience,
  DirectoryPort,
  OrgSource,
  RateLimitPort,
  Recipient,
  RecipientPort,
} from '@scheduler/engine-notifications';
import { ORG_WIDE } from '@scheduler/engine-notifications';

const MAX_DEVICES = 5;
const MAX_PEOPLE = 100;

interface MemberData {
  readonly roles?: readonly string[];
  readonly active?: boolean;
  readonly orgId?: string;
}

/** Whether `pid` is an active person holding `role` in the unit (or in any unit for ORG_WIDE). */
async function holdsRole(db: Firestore, orgId: string, pid: string, role: Audience, unit: string) {
  const snap = await db
    .collectionGroup('memberships')
    .where('orgId', '==', orgId)
    .where('personId', '==', pid)
    .get();
  return snap.docs.some((d) => {
    const m = d.data() as MemberData;
    const here = unit === ORG_WIDE || d.ref.parent.parent?.id === unit;
    return here && m.active === true && (m.roles ?? []).includes(role);
  });
}

/**
 * The recipient as it is right now (Legal N10-2): an active person holding the role in the unit,
 * the university address on record (`emailLower`, never another address) and up to 5 device
 * tokens from `orgs/{o}/people/{p}/devices`. Nothing here is logged.
 */
export function createRecipientPort(db: Firestore, now: () => Date): RecipientPort {
  return {
    async resolve(orgId, pid, role, unitId): Promise<Recipient> {
      const person = await db.doc(`orgs/${orgId}/people/${pid}`).get();
      const data = person.data() as
        { status?: string; emailLower?: string; orgAdmin?: boolean } | undefined;
      const active = person.exists && data?.status === 'active';
      const email =
        typeof data?.emailLower === 'string' && data.emailLower !== '' ? data.emailLower : null;
      const org = await db.doc(`orgs/${orgId}`).get();
      const trial = (org.data() as { kind?: string } | undefined)?.kind === 'trial';
      if (!active) return { member: false, email: null, pushTokens: [], trial };
      const devices = await db
        .collection(`orgs/${orgId}/people/${pid}/devices`)
        .limit(MAX_DEVICES)
        .get();
      const at = now().toISOString();
      // A device past its 60-day retention gets nothing, even before the sweep deletes it.
      const pushTokens = devices.docs.flatMap((d) => {
        const { token, expiresAt } = d.data() as { token?: unknown; expiresAt?: unknown };
        return typeof token === 'string' && typeof expiresAt === 'string' && expiresAt > at
          ? [token]
          : [];
      });
      const member =
        role === 'org_admin'
          ? data?.orgAdmin === true
          : await holdsRole(db, orgId, pid, role, unitId);
      return { member, email, pushTokens, trial };
    },
  };
}

/** Hosts and unit admins by ID only; at most 100 (more fails closed in the engine). */
export function createDirectoryPort(db: Firestore): DirectoryPort {
  return {
    async hostsOf(_orgId, eventPath) {
      const event = await db.doc(eventPath).get();
      const hosts = (event.data() as { hostIds?: unknown } | undefined)?.hostIds;
      return Array.isArray(hosts) ? hosts.filter((h): h is string => typeof h === 'string') : [];
    },
    async adminsOf(orgId, unitId) {
      const snap = await db
        .collection(`orgs/${orgId}/units/${unitId}/memberships`)
        .where('roles', 'array-contains', 'unit_admin')
        .limit(MAX_PEOPLE + 1)
        .get();
      return snap.docs.filter((d) => (d.data() as MemberData).active === true).map((d) => d.id);
    },
    async orgAdminsOf(orgId) {
      const snap = await db
        .collection(`orgs/${orgId}/people`)
        .where('orgAdmin', '==', true)
        .limit(MAX_PEOPLE + 1)
        .get();
      const active = snap.docs.filter((d) => (d.data() as { status?: string }).status === 'active');
      return active.map((d) => d.id);
    },
    async emailOf(orgId, pid) {
      const person = await db.doc(`orgs/${orgId}/people/${pid}`).get();
      const email = (person.data() as { emailLower?: unknown } | undefined)?.emailLower;
      return typeof email === 'string' ? email : null;
    },
    async startOf(_orgId, eventPath) {
      const event = await db.doc(eventPath).get();
      const at = (event.data() as { startsAt?: unknown } | undefined)?.startsAt;
      return typeof at === 'string' ? at : null;
    },
  };
}

/** Active organizations and their time zones, for the weekly job. */
export function createOrgSource(db: Firestore): OrgSource {
  return {
    async activeOrgs() {
      const orgs = await db.collection('orgs').where('status', '==', 'active').limit(500).get();
      const found = await Promise.all(
        orgs.docs.map(async (o) => {
          const profile = await db.doc(`orgs/${o.id}/public/profile`).get();
          const zone = (profile.data() as { timezone?: unknown } | undefined)?.timezone;
          return typeof zone === 'string' ? [{ orgId: o.id, timeZone: zone }] : [];
        }),
      );
      return found.flat();
    },
  };
}

/** 60 feed requests per key per hour on one instance (the key is a hash, never the token). */
export function createRateLimiter(
  now: () => number,
  limit = 60,
  windowMs = 3_600_000,
): RateLimitPort {
  const seen = new Map<string, number[]>();
  return {
    allow(key) {
      const fresh = (seen.get(key) ?? []).filter((t) => now() - t < windowMs);
      if (fresh.length >= limit) return Promise.resolve(false);
      seen.set(key, [...fresh, now()]);
      return Promise.resolve(true);
    },
  };
}
