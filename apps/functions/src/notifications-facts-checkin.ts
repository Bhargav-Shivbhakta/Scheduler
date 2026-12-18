import type { Firestore } from 'firebase-admin/firestore';
import { PRODUCT_NAME } from '@scheduler/pack-proctoring';
import { parseEventPath } from '@scheduler/engine-notifications';

type Data = Record<string, unknown> | undefined;
const read = async (db: Firestore, path: string): Promise<Data> =>
  (await db.doc(path).get()).data() as Data;
const str = (v: unknown, fallback: string): string =>
  typeof v === 'string' && v !== '' ? v : fallback;
const HOUR = 3_600_000;
const MINUTE = 60_000;

/** `Wed, Mar 10, 10:00 AM PST` in the organization's zone; the stored time is UTC. */
function stamp(iso: unknown, zone: string): string {
  const d = new Date(String(iso));
  if (Number.isNaN(d.getTime())) throw new Error('RECORD_INVALID: time');
  const f = new Intl.DateTimeFormat('en-US', {
    timeZone: zone,
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    timeZoneName: 'short',
  });
  return f.format(d);
}
const dayOf = (iso: string, zone: string): string =>
  new Intl.DateTimeFormat('en-US', {
    timeZone: zone,
    weekday: 'short',
    month: 'short',
    day: 'numeric',
  }).format(new Date(iso));

/** The deployment's privacy contact, and the stand-in texts that mean "not set yet" (the web gate's `legal.placeholders`). */
export interface LegalSetting {
  readonly privacyContact: string;
  readonly placeholders: readonly string[];
}
export const NO_LEGAL: LegalSetting = { privacyContact: '', placeholders: [] };

/** The real privacy contact, or undefined while it is unset or a placeholder (fail closed). */
export function privacyContactOf(legal: LegalSetting): string | undefined {
  const value = legal.privacyContact.trim();
  return value === '' || legal.placeholders.includes(value) ? undefined : value;
}

/** The Monday of an ISO week such as `2027-W10`, as `Mon, Mar 8`; an unreadable key is empty (Legal L1). */
export function weekStart(weekKey: string, zone: string): string {
  const m = /^(\d{4})-W(\d{2})$/.exec(weekKey);
  if (m === null) return '';
  const jan4 = Date.UTC(Number(m[1]), 0, 4);
  const monday =
    jan4 -
    ((new Date(jan4).getUTCDay() + 6) % 7) * 86_400_000 +
    (Number(m[2]) - 1) * 7 * 86_400_000;
  return dayOf(new Date(monday + 12 * HOUR).toISOString(), zone);
}

/** The coordinator notice names the unit only: no person, course or exam (L16-10). */
async function unitOnly(db: Firestore, orgId: string, data: Record<string, unknown>) {
  const unit = await read(db, `orgs/${orgId}/units/${String(data['unitId'])}`);
  return { unit: str(unit?.['name'], 'your unit') };
}

/** The notices whose `{decideBy}` is the request's expiry. */
const DECIDE_KINDS: ReadonlySet<string> = new Set(['walkin_to_decide', 'walkin_confirm_needed']);

/** The sentence values of the T2-016 notices: course, exam, dates, unit; never a person. */
// @rule R-CHK-046
export async function checkinSlots(
  db: Firestore,
  orgId: string,
  kind: string,
  data: Record<string, unknown>,
  legal: LegalSetting = NO_LEGAL,
): Promise<Record<string, string>> {
  const privacyContact = privacyContactOf(legal);
  if (kind === 'late_rejected' && privacyContact === undefined) throw new Error('CONFIG_MISSING');
  const zone = str((await read(db, `orgs/${orgId}/public/profile`))?.['timezone'], '');
  if (zone === '') throw new Error('RECORD_INVALID: organization time zone');
  if (kind === 'review_correction_over_limit') return unitOnly(db, orgId, data);
  const ref = parseEventPath(String(data['path'] ?? ''));
  const event = ref.orgId === orgId ? await read(db, ref.path) : undefined;
  if (event === undefined) throw new Error('RECORD_INVALID: event');
  const unitPath = `orgs/${orgId}/units/${ref.unitId}`;
  const offering = await read(db, `${unitPath}/offerings/${String(event['offeringId'])}`);
  const unit = await read(db, unitPath);
  const start = Date.parse(String(event['startsAt']));
  const end = Date.parse(String(event['endsAt']));
  const win = await read(db, `${unitPath}/checkinWindows/${ref.eventId}`);
  const closes = str(win?.['closesAt'], new Date(Math.min(start + 10 * MINUTE, end)).toISOString());
  const code = `${str(offering?.['subject'], 'Course')} ${str(offering?.['catalog'], '')}`.trim();
  return {
    course: code,
    eventKind: str(event['kind'], 'exam'),
    date: dayOf(String(event['startsAt']), zone),
    unit: str(unit?.['name'], 'your unit'),
    until: stamp(closes, zone),
    confirmBy: stamp(new Date(end + 24 * HOUR).toISOString(), zone),
    decideBy: DECIDE_KINDS.has(kind) ? stamp(data['expiresAt'], zone) : '',
    week: weekStart(String(data['weekKey'] ?? ''), zone),
    privacyContact: privacyContact ?? '',
    product: PRODUCT_NAME,
    productCap: `${PRODUCT_NAME.charAt(0).toUpperCase()}${PRODUCT_NAME.slice(1)}`,
  };
}

/** Every kind whose values `checkinSlots` supplies. */
export const CHECKIN_KINDS: ReadonlySet<string> = new Set([
  'checkin_open',
  'checkin_not_run_host',
  'checkin_not_run_admin',
  'late_cleared',
  'late_rejected',
  'walkin_original_absent',
  'walkin_pending_original',
  'walkin_covered_original',
  'walkin_amended_original',
  'walkin_confirm_needed',
  'walkin_unresolved_original',
  'walkin_approved',
  'walkin_declined',
  'walkin_expired',
  'walkin_to_decide',
  'walkin_refused_coordinator',
  'review_correction_over_limit',
  'correction_over_limit_worker',
]);
