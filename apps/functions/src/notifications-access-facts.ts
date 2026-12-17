import type { Firestore } from 'firebase-admin/firestore';
import { PRODUCT_NAME } from '@scheduler/pack-proctoring';

type Data = Record<string, unknown> | undefined;
const read = async (db: Firestore, path: string): Promise<Data> =>
  (await db.doc(path).get()).data() as Data;

/** The access kinds whose sentences carry unit and date slots (Legal 2026-12-17 §6.2). */
export const ACCESS_KINDS: readonly string[] = [
  'access_welcome',
  'access_ending',
  'access_extended',
  'access_reopened',
  'access_endedEarly',
  'access_ended',
  'access_ending_admin',
];

function setting(name: string): string {
  const value = process.env[name];
  if (value === undefined || value === '') throw new Error(`CONFIG_MISSING: ${name}`);
  return value;
}

const day = (iso: string, timeZone: string): string =>
  new Intl.DateTimeFormat('en-US', {
    timeZone,
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  }).format(new Date(iso));

/** The zone's short name at that instant (PST or PDT), so the sentence is right across a DST change. */
function zoneName(iso: string, timeZone: string): string {
  const parts = new Intl.DateTimeFormat('en-US', { timeZone, timeZoneName: 'short' }).formatToParts(
    new Date(iso),
  );
  return parts.find((p) => p.type === 'timeZoneName')?.value ?? timeZone;
}

/** `1 shift after that date was released` or `3 shifts after that date were released`. */
export const shiftsText = (count: unknown): string => {
  const n = typeof count === 'number' && Number.isSafeInteger(count) && count >= 0 ? count : 0;
  return n === 1
    ? '1 shift after that date was released'
    : `${n} shifts after that date were released`;
};

/** The last day of access: the stored end is exclusive, so the day is one millisecond earlier. */
const lastDay = (endsAt: string): string => new Date(Date.parse(endsAt) - 1).toISOString();

/**
 * The slot values of an access notice. Dates are read from the membership at send time, so a
 * notice that went stale (an extension came after it was queued) shows the current dates.
 */
// @rule R-NOT-050
// @rule R-NOT-051
export async function accessSlots(
  db: Firestore,
  orgId: string,
  kind: string,
  data: Record<string, unknown>,
  pid: string,
): Promise<Record<string, string>> {
  const unitId = String(data['unitId']);
  const unit = await read(db, `orgs/${orgId}/units/${unitId}`);
  const zone = (await read(db, `orgs/${orgId}/public/profile`))?.['timezone'];
  if (typeof unit?.['name'] !== 'string' || typeof zone !== 'string')
    throw new Error('RECORD_INVALID: access notice');
  const unitName = unit['name'];
  if (kind === 'access_ending_admin') return { unit: unitName, n: String(data['count']) };
  const m = await read(db, `orgs/${orgId}/units/${unitId}/memberships/${pid}`);
  const access = m?.['workerAccess'] as { startsAt?: unknown; endsAt?: unknown } | undefined;
  if (typeof access?.endsAt !== 'string' || typeof access.startsAt !== 'string')
    throw new Error('RECORD_INVALID: access window');
  const end = lastDay(access.endsAt);
  const base = { unit: unitName, TZ: zoneName(end, zone), date: day(end, zone) };
  if (kind === 'access_welcome')
    return {
      ...base,
      product: PRODUCT_NAME,
      startDate: day(access.startsAt, zone),
      endDate: base.date,
      privacyLink: `${setting('APP_BASE_URL')}/privacy`,
    };
  if (kind === 'access_ended')
    return { ...base, product: PRODUCT_NAME, PRIVACY_CONTACT: setting('PRIVACY_CONTACT') };
  if (kind === 'access_endedEarly') return { ...base, shifts: shiftsText(data['count']) };
  return base;
}
