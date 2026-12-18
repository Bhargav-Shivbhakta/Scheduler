import type { OfferingRef } from './enrol-confirm-for';
import type { TxScope } from './ports';
import { asRecord } from './validate';

const DAY = 86_400_000;

/** The org-zone calendar day of an instant, as `2027-03-10`. */
const dayIn = (ms: number, zone: string): string =>
  new Intl.DateTimeFormat('en-CA', {
    timeZone: zone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date(ms));

/** The first instant of the org-zone day after `date` (the moment a term that ends on `date` is over). */
function endOfDay(date: string, zone: string): number {
  let lo = Date.parse(`${date}T00:00:00Z`) - 14 * 3_600_000;
  let hi = lo + 2 * DAY + 28 * 3_600_000;
  while (hi - lo > 1000) {
    const mid = Math.floor((lo + hi) / 2);
    if (dayIn(mid, zone) > date) hi = mid;
    else lo = mid;
  }
  return hi;
}

export type TermState = 'current' | 'just_ended' | 'other';

/** `just_ended`: the term's last day finished less than 24 hours ago (R-EXM-047). */
export function termStateOf(
  term: Record<string, unknown> | undefined,
  now: number,
  zone: string,
): TermState {
  const { startsOn, endsOn } = term ?? {};
  if (typeof startsOn !== 'string' || typeof endsOn !== 'string') return 'other';
  const today = dayIn(now, zone);
  if (startsOn <= today && today <= endsOn) return 'current';
  return today > endsOn && now - endOfDay(endsOn, zone) < DAY ? 'just_ended' : 'other';
}

/** The caller is a walk-in on a request still waiting for a decision in this offering. */
export async function hasPendingWalkIn(
  scope: TxScope,
  ref: OfferingRef,
  pid: string,
): Promise<boolean> {
  const unit = `orgs/${ref.orgId}/units/${ref.unitId}`;
  const rows = await scope.tx.listPage<unknown>(`${unit}/substitutions`, {
    where: { field: 'walkInPersonId', equals: pid },
    limit: 100,
  });
  for (const row of rows) {
    const sub = asRecord(row.data);
    if (sub?.['status'] !== 'pending' || typeof sub['eventId'] !== 'string') continue;
    const event = asRecord(await scope.tx.get<unknown>(`${unit}/events/${sub['eventId']}`));
    if (event?.['offeringId'] === ref.offeringId) return true;
  }
  return false;
}
