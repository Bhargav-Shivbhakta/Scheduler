import type { Ctx } from '../identity';
import { zonedToUtc } from '../rules';
import { localClock, localStamp } from './clock';
import { invalidInput, recordInvalid, tooLarge } from './errors';
import { checkCtx, parseUnitPath, roleError } from './guard';
import { partReadyAt, periodPart, requireReadyBeforeApprover } from './periods';
import { loadReportingEnv } from './policy';
import type { ReportingEnv } from './policy';
import type { ReportScope, ShiftSource } from './ports';
import { buildPeople } from './summary';
import { logRead, officialDisclosure, ownDisclosure, refuse } from './trail';
import type { ReadResult } from './trail';
import { MAX_SHIFTS, SUMMARY_CATEGORIES } from './types';
import type { PeriodPart, ReportCopy, ShiftFact, WeeklySummary } from './types';
import { asRecord, isId, nowMs, requireMonthKey, requireWeekKey } from './validate';

export interface SummaryDeps {
  readonly source: ShiftSource;
  readonly copy: ReportCopy;
}

export interface SummaryInput {
  readonly unitPath: string;
  readonly weekKey: string;
  readonly monthKey: string;
}

function checkInput(raw: unknown): SummaryInput {
  const r = asRecord(raw);
  const known = ['unitPath', 'weekKey', 'monthKey'];
  if (r === undefined || Object.keys(r).some((k) => !known.includes(k)))
    throw invalidInput('The request is not valid.');
  parseUnitPath(r['unitPath']);
  return {
    unitPath: r['unitPath'] as string,
    weekKey: requireWeekKey(r['weekKey']),
    monthKey: requireMonthKey(r['monthKey']),
  };
}

async function unitName(scope: ReportScope, unitPath: string): Promise<string> {
  const doc = await scope.tx.get<{ name?: unknown }>(unitPath);
  if (typeof doc?.name !== 'string' || doc.name === '') throw recordInvalid('unit');
  return doc.name;
}

async function namesOf(scope: ReportScope, orgId: string, ids: readonly string[]) {
  const names = new Map<string, string>();
  for (const id of ids) {
    if (!isId(id)) throw recordInvalid('person');
    const person = await scope.tx.get<{ displayName?: unknown }>(`orgs/${orgId}/people/${id}`);
    if (typeof person?.displayName !== 'string') throw recordInvalid('person');
    names.set(id, person.displayName);
  }
  return names;
}

export interface Loaded {
  readonly env: ReportingEnv;
  readonly part: PeriodPart;
  readonly facts: readonly ShiftFact[];
  readonly readyAtMs: number;
}

/** The month so far: from the first day of the part's month to the end of the part. */
export async function loadFacts(
  input: SummaryInput,
  fetch: (
    range: { fromMs: number; toMs: number },
    limit: number,
  ) => ReturnType<ShiftSource['unitShifts']>,
  scope: ReportScope,
  orgId: string,
): Promise<Loaded> {
  const env = await loadReportingEnv(scope.tx, orgId);
  const part = periodPart(env, input.weekKey, input.monthKey);
  const fromMs = zonedToUtc(`${input.monthKey}-01`, 0, env.timeZone);
  const page = await fetch({ fromMs, toMs: Date.parse(part.endsAt) }, MAX_SHIFTS);
  if (page.truncated) throw tooLarge('summary');
  requireReadyBeforeApprover(part, { ...env, ...env.reporting });
  const readyAtMs = partReadyAt(part);
  return { env, part, facts: page.facts, readyAtMs };
}

/** "Not final" text for a summary read before it is ready (L13-6), else null. */
function bannerFor(copy: ReportCopy, at: number, readyAtMs: number, timeZone: string) {
  return at < readyAtMs
    ? copy.notFinal.replaceAll('{date}', localClock(readyAtMs, timeZone).date)
    : null;
}

async function assemble(
  scope: ReportScope,
  ctx: Ctx,
  input: SummaryInput,
  loaded: Loaded,
  copy: ReportCopy,
  withContest: boolean,
  withLate = false,
): Promise<WeeklySummary> {
  const { env, part, facts, readyAtMs } = loaded;
  const from = Date.parse(part.startsAt);
  const inPart = facts.filter((f) => f.startsAt >= from && f.startsAt < Date.parse(part.endsAt));
  const names = await namesOf(scope, ctx.orgId, [...new Set(inPart.map((f) => f.personId))]);
  const unit = await unitName(scope, input.unitPath);
  const people = buildPeople({
    facts,
    part,
    timeZone: env.timeZone,
    copy,
    unitName: unit,
    names,
    readyAtMs,
    withContest,
    withLate,
  });
  const at = nowMs(scope.now);
  return {
    unitId: parseUnitPath(input.unitPath).unitId,
    weekKey: part.weekKey,
    monthKey: part.monthKey,
    startDate: part.startDate,
    endDate: part.endDate,
    notice: copy.notice,
    generatedAt: new Date(at).toISOString(),
    generatedLabel: copy.generated.replaceAll('{date}', localStamp(at, env.timeZone)),
    readyAt: new Date(readyAtMs).toISOString(),
    banner: bannerFor(copy, at, readyAtMs, env.timeZone),
    people,
  };
}

type Via = 'summaries' | 'exports';
const target = (i: SummaryInput, via: Via) => `${i.unitPath}/${via}/${i.weekKey}_${i.monthKey}`;
const period = (i: SummaryInput) => `${i.weekKey}_${i.monthKey}`;

/**
 * A unit admin reads the weekly summary of their own unit: each worker with a shift in the part,
 * the rows, the part and month-to-date subtotals. It is computed now and never stored (R13-9).
 * Every call that returns people logs a `timesheet_review` disclosure naming each of them in the
 * same transaction; if the log fails the read fails (R-RPT-004). A refused call logs
 * `read.denied` and is returned, not thrown, so the entry commits (call `unwrapRead` after).
 */
// @rule R-RPT-003
// @rule R-RPT-005
// @rule R-RPT-010
// @rule R-RPT-014
export async function weeklySummary(
  rawCtx: unknown,
  rawInput: unknown,
  scope: ReportScope,
  deps: SummaryDeps,
  via: Via = 'summaries',
): Promise<ReadResult<WeeklySummary>> {
  const ctx = checkCtx(rawCtx);
  const input = checkInput(rawInput);
  const denied = roleError(ctx, input.unitPath, 'unit_admin');
  if (denied) return refuse(scope, ctx, target(input, via), SUMMARY_CATEGORIES, denied);
  const fetch = (r: { fromMs: number; toMs: number }, n: number) =>
    deps.source.unitShifts(ctx, input.unitPath, r, scope, n);
  const loaded = await loadFacts(input, fetch, scope, ctx.orgId);
  const value = await assemble(scope, ctx, input, loaded, deps.copy, false, via === 'summaries');
  const subjects = value.people.map((p) => p.personId);
  const disclosure = officialDisclosure(ctx, subjects, 'timesheet_review', SUMMARY_CATEGORIES);
  await logRead(scope, ctx, target(input, via), disclosure, {
    kind: 'weeklySummary',
    period: period(input),
  });
  return { ok: true, value };
}

/**
 * A worker reads their OWN summary for one part of a unit they work in: the same rows and
 * statuses the unit admin sees, plus what they need to ask for a correction (R-RPT-011). The
 * request names no person; the person is always the caller. Logged as a `self` disclosure.
 */
// @rule R-RPT-011
export async function mySummary(
  rawCtx: unknown,
  rawInput: unknown,
  scope: ReportScope,
  deps: SummaryDeps,
): Promise<ReadResult<WeeklySummary>> {
  const ctx = checkCtx(rawCtx);
  const input = checkInput(rawInput);
  const denied = roleError(ctx, input.unitPath, 'worker');
  if (denied) return refuse(scope, ctx, target(input, 'summaries'), SUMMARY_CATEGORIES, denied);
  const fetch = (r: { fromMs: number; toMs: number }, n: number) =>
    deps.source.ownShifts(ctx, input.unitPath, r, scope, n);
  const loaded = await loadFacts(input, fetch, scope, ctx.orgId);
  const own = { ...loaded, facts: loaded.facts.filter((f) => f.personId === ctx.pid) };
  const value = await assemble(scope, ctx, input, own, deps.copy, true);
  const disclosure = ownDisclosure(ctx, SUMMARY_CATEGORIES);
  await logRead(scope, ctx, target(input, 'summaries'), disclosure, {
    kind: 'mySummary',
    period: period(input),
  });
  return { ok: true, value };
}
