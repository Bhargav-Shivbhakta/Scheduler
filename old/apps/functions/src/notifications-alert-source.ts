import type { Firestore } from 'firebase-admin/firestore';
import { ALERT_THRESHOLDS, markPathOf, parseEventPath } from '@scheduler/engine-notifications';
import type { AlertCandidate, AlertSource } from '@scheduler/engine-notifications';

const HOUR = 3_600_000;
/** Locked events looked at per run, nearest start first; the list handed on is shorter. */
const SCAN_LIMIT = 1000;
const WIDEST = Math.max(...ALERT_THRESHOLDS);

interface EventData {
  readonly startsAt?: unknown;
  readonly status?: unknown;
  readonly alertsSent?: unknown;
}

const numbers = (v: unknown): number[] =>
  Array.isArray(v) ? v.filter((n): n is number => Number.isSafeInteger(n)) : [];

/** The unit's alert hours that have a template (72, 48 and 24); anything else is not alerted. */
async function hoursOf(db: Firestore, cache: Map<string, number[]>, unitPath: string) {
  const known = cache.get(unitPath);
  if (known !== undefined) return known;
  const policy = await db.doc(`${unitPath}/policies/current`).get();
  const all = numbers((policy.data() as { alertHours?: unknown } | undefined)?.alertHours);
  const hours = all.filter((h) => (ALERT_THRESHOLDS as readonly number[]).includes(h));
  cache.set(unitPath, hours);
  return hours;
}

/** The threshold the engine would send now: the latest due one that Calendar has not passed. */
function latestDue(e: EventData, hours: readonly number[], now: number): number | undefined {
  const start = Date.parse(String(e.startsAt));
  const sent = numbers(e.alertsSent);
  return hours.filter((h) => !sent.includes(h) && start - h * HOUR <= now).sort((a, b) => a - b)[0];
}

async function openSlots(db: Firestore, eventPath: string): Promise<number> {
  const snap = await db.collection(`${eventPath}/slots`).limit(501).get();
  if (snap.docs.length > 500) throw new Error('TOO_MANY_DOCUMENTS: slots');
  return snap.docs.filter((d) => (d.data() as { state?: unknown }).state === 'open').length;
}

/**
 * Locked events starting within the widest alert window (one bounded collection-group query, index
 * on status and startsAt), skipping those whose due threshold already has a mark, so the same
 * early events never crowd out the later ones. Calendar's `alertsSent` is only read.
 */
export function createAlertSource(db: Firestore): AlertSource {
  return {
    async candidates(nowIso, limit): Promise<readonly AlertCandidate[]> {
      const now = Date.parse(nowIso);
      const snap = await db
        .collectionGroup('events')
        .where('status', '==', 'locked')
        .where('startsAt', '>', nowIso)
        .where('startsAt', '<=', new Date(now + WIDEST * HOUR).toISOString())
        .orderBy('startsAt')
        .limit(SCAN_LIMIT)
        .get();
      const cache = new Map<string, number[]>();
      const found: AlertCandidate[] = [];
      for (const doc of snap.docs) {
        if (found.length >= limit) break;
        const ref = parseEventPath(doc.ref.path);
        const e = doc.data() as EventData;
        const alertHours = await hoursOf(db, cache, `orgs/${ref.orgId}/units/${ref.unitId}`);
        const due = latestDue(e, alertHours, now);
        if (due === undefined) continue;
        if ((await db.doc(markPathOf(ref.orgId, `${ref.eventId}_t${due}`)).get()).exists) continue;
        const unfilledSlots = await openSlots(db, ref.path);
        if (unfilledSlots < 1) continue;
        found.push({
          path: ref.path,
          startsAt: String(e.startsAt),
          status: String(e.status),
          unfilledSlots,
          alertsSent: numbers(e.alertsSent),
          alertHours,
        });
      }
      return found;
    },
  };
}
