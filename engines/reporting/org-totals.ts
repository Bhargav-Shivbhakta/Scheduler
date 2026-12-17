import { record } from '../audit';
import { invalidInput, recordInvalid, tooLarge } from './errors';
import { checkCtx, parseOrgPath, roleError } from './guard';
import type { EventLister, ReportScope } from './ports';
import { allEvents } from './report-common';
import type { ReportPage } from './report-common';
import { allowReportField, refuse } from './trail';
import type { ReadResult } from './trail';
import { MAX_RANGE_MS, REPORT_CATEGORIES, REPORT_PAGE_DEFAULT, REPORT_PAGE_MAX } from './types';
import { asRecord, instantOf, isId, requireInt } from './validate';

export interface UnitTotal {
  readonly unitId: string;
  readonly name: string;
  /** Head count: active workers in the unit. */
  readonly workers: number;
  readonly events: number;
  readonly slots: number;
  readonly scheduledMinutes: number;
}

const EVENT_CAP = 400;
const MEMBER_PAGE = 500;
/** A unit with more members than this is refused, never counted short. */
const MEMBER_PAGES_MAX = 20;
const KEYS = ['orgPath', 'from', 'to', 'afterId', 'limit'];

interface TotalsInput {
  readonly orgPath: string;
  readonly range: { fromMs: number; toMs: number };
  readonly afterId?: string;
  readonly limit: number;
}

function checkTotalsInput(raw: unknown): TotalsInput {
  const r = asRecord(raw);
  const from = instantOf(r?.['from']);
  const to = instantOf(r?.['to']);
  if (r === undefined || Object.keys(r).some((k) => !KEYS.includes(k)))
    throw invalidInput('The request is not valid.');
  if (from === undefined || to === undefined || to <= from)
    throw invalidInput('The range is not valid.');
  if (to - from > MAX_RANGE_MS) throw invalidInput('The range is longer than six months.');
  if (r['afterId'] !== undefined && !isId(r['afterId']))
    throw invalidInput('The afterId is not valid.');
  const limit =
    r['limit'] === undefined
      ? REPORT_PAGE_DEFAULT
      : requireInt(r['limit'], 'limit', 1, REPORT_PAGE_MAX);
  return {
    orgPath: `orgs/${parseOrgPath(r['orgPath'])}`,
    range: { fromMs: from, toMs: to },
    limit,
    ...(r['afterId'] === undefined ? {} : { afterId: r['afterId'] as string }),
  };
}

/**
 * What an organization admin sees: totals per unit (head counts and scheduled slot minutes), one
 * page of units at a time, and never a person's row (R13-4 b, R-RPT-014). Every page carries the
 * not-a-time-record notice (R13-2 b). Writes one plain audit entry, no subjects.
 */
// @rule R-RPT-014
export async function orgUnitTotals(
  rawCtx: unknown,
  rawInput: unknown,
  scope: ReportScope,
  deps: { readonly events: EventLister; readonly notice: string },
): Promise<ReadResult<ReportPage<UnitTotal>>> {
  const ctx = checkCtx(rawCtx);
  const input = checkTotalsInput(rawInput);
  const { orgPath } = input;
  const denied = roleError(ctx, orgPath, 'org_admin');
  if (denied) return refuse(scope, ctx, `${orgPath}/reports/orgTotals`, REPORT_CATEGORIES, denied);
  const units = await scope.tx.listPage<{ name?: unknown; status?: unknown }>(`${orgPath}/units`, {
    limit: input.limit,
    ...(input.afterId === undefined ? {} : { afterId: input.afterId }),
  });
  const rows: UnitTotal[] = [];
  for (const u of units)
    rows.push(await totalOf(scope, deps, `${orgPath}/units/${u.id}`, u, input.range));
  const { fromMs, toMs } = input.range;
  const entry = {
    actorId: ctx.pid,
    action: 'report.read',
    target: orgPath,
    after: { kind: 'orgTotals', period: `${fromMs}_${toMs}` },
    categories: REPORT_CATEGORIES,
  };
  await record(scope.auditTx, ctx.orgId, entry, { ...scope, allowField: allowReportField });
  const last = units[units.length - 1];
  const next = units.length === input.limit && last ? last.id : null;
  return { ok: true, value: { notice: deps.notice, rows, next } };
}

/** Counts every active worker of a unit, page by page; a unit too large to count is refused. */
async function countWorkers(scope: ReportScope, unitPath: string): Promise<number> {
  let workers = 0;
  let after: string | undefined;
  for (let i = 0; i < MEMBER_PAGES_MAX; i += 1) {
    const page = await scope.tx.listPage<Record<string, unknown>>(`${unitPath}/memberships`, {
      limit: MEMBER_PAGE,
      ...(after === undefined ? {} : { afterId: after }),
    });
    workers += page.filter(
      (m) =>
        m.data['active'] === true &&
        Array.isArray(m.data['roles']) &&
        m.data['roles'].includes('worker'),
    ).length;
    const last = page[page.length - 1];
    if (page.length < MEMBER_PAGE || last === undefined) return workers;
    after = last.id;
  }
  throw tooLarge('unit');
}

async function totalOf(
  scope: ReportScope,
  deps: { readonly events: EventLister },
  unitPath: string,
  unit: { id: string; data: { name?: unknown } },
  range: { fromMs: number; toMs: number },
): Promise<UnitTotal> {
  if (typeof unit.data.name !== 'string') throw recordInvalid('unit');
  const workers = await countWorkers(scope, unitPath);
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
