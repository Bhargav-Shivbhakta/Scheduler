import { API_CODE_FOR_REASON, checkEligibility } from '../rules';
import { ledgerView } from '../hours';
import type { HoursTx } from '../hours';
import { parseSlot } from './docs';
import { isBookingError, viaRules } from './errors';
import { eligibilityInput } from './eligibility';
import { loadBooking, loadEnv } from './load';
import type { Env, PersonState } from './load';
import { parseEventPath, slotsOf } from './paths';
import type { SnapshotReader } from './ports';
import { nowMs, requireInstant } from './validate';
import { weekKeyFor } from '../rules';

/** Plain reads only (no transaction, no locks): the result is a hint for who to tell. */
export interface EligibilityReader extends SnapshotReader {
  listMemberships: HoursTx['listMemberships'];
}

/** Most open slots one event may be asked about; more than this fails closed. */
export const MAX_ELIGIBILITY_SLOTS = 50;

/** The hours view needs a `set` it never calls; here it refuses, so a read can never write. */
export function readOnlyHours(r: EligibilityReader): HoursTx {
  return {
    get: (p) => r.get(p),
    listMemberships: r.listMemberships,
    set: () => {
      throw new Error('READ_ONLY: an eligibility read never writes');
    },
  };
}

async function personFor(r: EligibilityReader, env: Env, pid: string): Promise<PersonState> {
  const base = await loadBooking(r, env, pid, nowMs(r.now));
  const startsAt = requireInstant(env.slot.startsAt, 'slot start');
  const weekKey = viaRules(() =>
    weekKeyFor(startsAt, env.timeZone, env.orgPolicy.workweekStartDay),
  );
  const tx = readOnlyHours(r);
  return { ...base, weekKey, ledger: await ledgerView(tx, base.personPath, weekKey) };
}

/** The slots of the event that are open now; a hold or a taken slot is left to Rules. */
async function openSlotPaths(r: EligibilityReader, eventPath: string): Promise<string[]> {
  const rows = await r.listAll<unknown>(slotsOf(eventPath));
  if (rows.length > MAX_ELIGIBILITY_SLOTS) throw new Error('TOO_MANY_SLOTS: ' + eventPath);
  return rows
    .filter((row) => parseSlot(row.data).state === 'open')
    .map((row) => `${slotsOf(eventPath)}/${row.id}`);
}

/**
 * Which of these workers could claim a slot of the event right now, decided by Rules itself with
 * the same input a claim builds (caps, conflicts, hour limits, survey gate, enrolment). A worker
 * who would need an over-cap request is not listed; one with no booking record yet is not listed
 * (claims are refused for them too). Any other fault fails closed by throwing.
 */
// @rule R-ALR-007
export async function eligibleAmong(
  r: EligibilityReader,
  eventPath: string,
  pids: readonly string[],
): Promise<string[]> {
  parseEventPath(eventPath);
  const now = nowMs(r.now);
  const envs: Env[] = [];
  for (const path of await openSlotPaths(r, eventPath)) envs.push(await loadEnv(r, path));
  const found: string[] = [];
  for (const pid of pids) {
    if (await anySlotFits(r, envs, pid, now)) found.push(pid);
  }
  return found;
}

async function anySlotFits(r: EligibilityReader, envs: readonly Env[], pid: string, now: number) {
  const first = envs[0];
  if (first === undefined) return false;
  try {
    const person = await personFor(r, first, pid);
    return envs.some((env) => {
      const verdict = checkEligibility(eligibilityInput(env, person, { now, surveyGate: true }));
      return verdict.ok && !verdict.needsOverCapRequest;
    });
  } catch (error) {
    if (isBookingError(error) && error.code === 'BOOKING_RECORD_MISSING') return false;
    throw error;
  }
}

/** Whether one worker could take a slot of the event now, or the API reason they could not. */
export type EligibilityAnswer =
  { readonly ok: true } | { readonly ok: false; readonly reason: string };

/**
 * Like `eligibleAmong` for one worker, but says WHY not (the API reason, T-17). A worker who would
 * need an over-limit request is `ok`: the claim screen asks them the question. A fault fails closed.
 */
// @rule R-API-012
export async function eligibilityFor(
  r: EligibilityReader,
  eventPath: string,
  pid: string,
): Promise<EligibilityAnswer> {
  parseEventPath(eventPath);
  const now = nowMs(r.now);
  const envs: Env[] = [];
  for (const path of await openSlotPaths(r, eventPath)) envs.push(await loadEnv(r, path));
  const first = envs[0];
  if (first === undefined) return { ok: false, reason: 'SLOT_TAKEN' };
  try {
    const person = await personFor(r, first, pid);
    const verdicts = envs.map((env) =>
      checkEligibility(eligibilityInput(env, person, { now, surveyGate: true })),
    );
    if (verdicts.some((v) => v.ok)) return { ok: true };
    const refused = verdicts[0] as Extract<(typeof verdicts)[number], { ok: false }>;
    const api = API_CODE_FOR_REASON[refused.reason];
    return { ok: false, reason: api.reason ?? api.code };
  } catch (error) {
    if (isBookingError(error) && error.code === 'BOOKING_RECORD_MISSING')
      return { ok: false, reason: 'BOOKING_RECORD_MISSING' };
    throw error;
  }
}
