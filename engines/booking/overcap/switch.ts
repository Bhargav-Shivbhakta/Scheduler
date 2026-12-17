import { invalidInput } from '../errors';
import { loadFlags } from '../flags';
import { requestPathOf, requestsOf, unitPathOf } from '../paths';
import type { BookingRuntime, TxScope } from '../ports';
import { withRetry } from '../retry';
import { writeTrail } from '../trail';
import { asRecord, isId } from '../validate';
import { SWEEP_STATES } from './sweep';
import { voidRequest } from './void';

export interface SwitchResult {
  readonly enabled: boolean;
  /** Open requests ended because the switch went off. */
  readonly voided: number;
  /** Requests that could not be ended now; the expiry job still ends them at their time. */
  readonly failed: number;
}

const PAGE = 100;
const ORG_CATEGORY = 'organization';

function parseSwitch(owner: unknown, orgId: unknown, raw: unknown) {
  const o = asRecord(owner);
  if (o === undefined || !isId(o['uid'])) throw invalidInput('The caller context is not valid.');
  const input = asRecord(raw);
  const keys = Object.keys(input ?? {}).sort();
  const enabled = input?.['enabled'];
  const ref = input?.['instructionRef'];
  const shape = keys.every((k) => k === 'enabled' || k === 'instructionRef');
  if (!isId(orgId) || !shape || typeof enabled !== 'boolean')
    throw invalidInput('The switch request is not valid.');
  if (ref !== undefined && !isId(ref))
    throw invalidInput('The instruction reference is not valid.');
  if (enabled && ref === undefined)
    throw invalidInput('Switching requests on needs the reference of the written instruction.');
  return { uid: o['uid'], orgId, enabled, ref: ref as string | undefined };
}

/** Writes the flag and its audit entry in one transaction (R-HRS-055). */
async function writeSwitch(scope: TxScope, w: ReturnType<typeof parseSwitch>) {
  const path = `orgs/${w.orgId}/flags/current`;
  await loadFlags(scope.tx, w.orgId); // fails closed on a damaged flag record
  const flags = asRecord(await scope.tx.get<unknown>(path)) ?? {};
  const at = scope.now().toISOString();
  const record = {
    ...flags,
    overCapRequestsEnabled: w.enabled,
    overCapSwitch: { instructionRef: w.ref ?? null, setBy: w.uid, at },
  };
  scope.tx.set(path, record);
  await writeTrail(scope, w.orgId, {
    actorId: w.uid,
    action: w.enabled ? 'overcap.switchedOn' : 'overcap.switchedOff',
    target: path,
    subjectId: w.orgId,
    categories: [ORG_CATEGORY],
    after: { enabled: w.enabled, ...(w.ref === undefined ? {} : { instructionRef: w.ref }) },
    event: {
      type: 'overcap.switched',
      payload: { path, state: w.enabled ? 'on' : 'off' },
    },
  });
}

/** Ids of one collection, one page at a time, in ID order, resuming after the last one seen. */
async function* pages(
  runtime: BookingRuntime,
  path: string,
  where?: { field: string; equals: string },
) {
  let afterId: string | undefined;
  for (;;) {
    const options = { limit: PAGE, ...(where ? { where } : {}), ...(afterId ? { afterId } : {}) };
    const page = await withRetry(runtime, (scope) => scope.tx.listPage<unknown>(path, options));
    for (const row of page) yield row.id;
    if (page.length < PAGE) return;
    afterId = (page[page.length - 1] as { id: string }).id;
  }
}

async function voidAll(runtime: BookingRuntime, orgId: string) {
  let voided = 0;
  let failed = 0;
  for await (const unitId of pages(runtime, `orgs/${orgId}/units`)) {
    const unitPath = unitPathOf(orgId, unitId);
    for (const state of SWEEP_STATES) {
      for await (const id of pages(runtime, requestsOf(unitPath), {
        field: 'state',
        equals: state,
      })) {
        const path = requestPathOf(unitPath, id);
        try {
          const done = await withRetry(runtime, (scope) => voidRequest(scope, path, 'switch_off'));
          voided += Number(done);
        } catch {
          failed += 1; // never stops the rest; the expiry job ends it at its time
        }
      }
    }
  }
  return { voided, failed };
}

/**
 * The platform owner switches over-20 requests on or off for one organization, on the
 * university's written instruction (R-HRS-055). Turning on stores the instruction's reference and
 * is audited. Turning off ends every open request as `voided` (slots reopen, kept slots are
 * released with `hours_limit`, workers and coordinators get events), and approval refuses while
 * off. The caller resolves the platform owner first (Identity `resolvePlatformOwner`).
 */
// @rule R-HRS-055, R-HRS-064
export async function setOverCapSwitch(
  owner: unknown,
  orgId: unknown,
  input: unknown,
  runtime: BookingRuntime,
): Promise<SwitchResult> {
  const w = parseSwitch(owner, orgId, input);
  await withRetry(runtime, (scope) => writeSwitch(scope, w));
  if (w.enabled) return { enabled: true, voided: 0, failed: 0 };
  return { enabled: false, ...(await voidAll(runtime, w.orgId)) };
}
