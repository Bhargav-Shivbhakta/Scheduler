import { record } from '../audit';
import { invalidInput, recordInvalid } from './errors';
import { checkCtx, parseOrgPath, roleError } from './guard';
import type { EventLister, ReportScope } from './ports';
import { allEvents } from './report-common';
import { allowReportField, refuse } from './trail';
import type { ReadResult } from './trail';
import { REPORT_CATEGORIES } from './types';
import { asRecord, instantOf } from './validate';

export interface UnitTotal {
  readonly unitId: string;
  readonly name: string;
  /** Head count: active workers in the unit. */
  readonly workers: number;
  readonly events: number;
  readonly slots: number;
  readonly scheduledMinutes: number;
}

const UNIT_CAP = 200;
const EVENT_CAP = 400;

/**
 * What an organization admin sees: totals per unit (head counts and scheduled slot minutes) and
 * never a person's row (R13-4 b, R-RPT-014). Writes one plain audit entry, no subjects.
 */
// @rule R-RPT-014
export async function orgUnitTotals(
  rawCtx: unknown,
  rawInput: unknown,
  scope: ReportScope,
  deps: { readonly events: EventLister },
): Promise<ReadResult<readonly UnitTotal[]>> {
  const ctx = checkCtx(rawCtx);
  const r = asRecord(rawInput);
  const from = instantOf(r?.['from']);
  const to = instantOf(r?.['to']);
  if (r === undefined || from === undefined || to === undefined || to <= from)
    throw invalidInput('The range is not valid.');
  const orgPath = `orgs/${parseOrgPath(r['orgPath'])}`;
  const denied = roleError(ctx, orgPath, 'org_admin');
  if (denied) return refuse(scope, ctx, `${orgPath}/reports/orgTotals`, REPORT_CATEGORIES, denied);
  const units = await scope.tx.listPage<{ name?: unknown; status?: unknown }>(`${orgPath}/units`, {
    limit: UNIT_CAP,
  });
  const rows: UnitTotal[] = [];
  for (const u of units)
    rows.push(
      await totalOf(scope, deps, `${orgPath}/units/${u.id}`, u, { fromMs: from, toMs: to }),
    );
  const entry = {
    actorId: ctx.pid,
    action: 'report.read',
    target: orgPath,
    after: { kind: 'orgTotals', period: `${from}_${to}` },
    categories: REPORT_CATEGORIES,
  };
  await record(scope.auditTx, ctx.orgId, entry, { ...scope, allowField: allowReportField });
  return { ok: true, value: rows };
}

async function totalOf(
  scope: ReportScope,
  deps: { readonly events: EventLister },
  unitPath: string,
  unit: { id: string; data: { name?: unknown } },
  range: { fromMs: number; toMs: number },
): Promise<UnitTotal> {
  if (typeof unit.data.name !== 'string') throw recordInvalid('unit');
  const members = await scope.tx.listPage<Record<string, unknown>>(`${unitPath}/memberships`, {
    limit: 500,
  });
  const workers = members.filter(
    (m) =>
      m.data['active'] === true &&
      Array.isArray(m.data['roles']) &&
      m.data['roles'].includes('worker'),
  ).length;
  const ids = await allEvents(deps.events, { unitPath, range, limit: 100 }, EVENT_CAP);
  const { events, slots, minutes } = await sumEvents(scope, unitPath, ids);
  return {
    unitId: unit.id,
    name: unit.data.name,
    workers,
    events,
    slots,
    scheduledMinutes: minutes,
  };
}

async function sumEvents(
  scope: ReportScope,
  unitPath: string,
  ids: readonly string[],
): Promise<{ events: number; slots: number; minutes: number }> {
  let events = 0;
  let slots = 0;
  let minutes = 0;
  for (const id of ids) {
    const e = asRecord(await scope.tx.get<unknown>(`${unitPath}/events/${id}`));
    if (
      e === undefined ||
      !Number.isSafeInteger(e['requiredSlots']) ||
      !Number.isSafeInteger(e['creditMinutes'])
    )
      throw recordInvalid('event');
    if (e['status'] === 'cancelled') continue;
    events += 1;
    slots += e['requiredSlots'] as number;
    minutes += (e['requiredSlots'] as number) * (e['creditMinutes'] as number);
  }
  return { events, slots, minutes };
}
