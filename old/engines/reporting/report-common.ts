import type { Ctx } from '../identity';
import { invalidInput, tooLarge } from './errors';
import { checkCtx, parseUnitPath, roleError } from './guard';
import type { EventLister, ReportScope } from './ports';
import { logRead, refuse } from './trail';
import type { ReadResult } from './trail';
import { MAX_RANGE_MS, REPORT_CATEGORIES, REPORT_PAGE_DEFAULT, REPORT_PAGE_MAX } from './types';
import { asRecord, instantOf, isId, requireInt, requireWeekKey } from './validate';

export interface ReportPage<T> {
  readonly notice: string;
  readonly rows: readonly T[];
  /** Pass as `afterId` for the next page; null on the last page. */
  readonly next: string | null;
}

export interface Range {
  readonly fromMs: number;
  readonly toMs: number;
}

export interface ReportInput {
  readonly unitPath: string;
  readonly range?: Range;
  readonly termId?: string;
  readonly weekKey?: string;
  readonly afterId?: string;
  readonly limit: number;
}

const KEYS = ['unitPath', 'from', 'to', 'termId', 'weekKey', 'afterId', 'limit'];

/** Reads and checks a report request; unknown fields, bad times and bad paging are refused. */
export function checkReportInput(raw: unknown): ReportInput {
  const r = asRecord(raw);
  if (r === undefined || Object.keys(r).some((k) => !KEYS.includes(k)))
    throw invalidInput('The request is not valid.');
  parseUnitPath(r['unitPath']);
  const limit =
    r['limit'] === undefined
      ? REPORT_PAGE_DEFAULT
      : requireInt(r['limit'], 'limit', 1, REPORT_PAGE_MAX);
  const from = instantOf(r['from']);
  const to = instantOf(r['to']);
  if (
    (r['from'] !== undefined || r['to'] !== undefined) &&
    (from === undefined || to === undefined || to <= from)
  )
    throw invalidInput('The range is not valid.');
  if (from !== undefined && to !== undefined && to - from > MAX_RANGE_MS)
    throw invalidInput('The range is longer than six months.');
  if (r['weekKey'] !== undefined) requireWeekKey(r['weekKey']);
  for (const k of ['termId', 'afterId'])
    if (r[k] !== undefined && !isId(r[k])) throw invalidInput(`The ${k} is not valid.`);
  return {
    unitPath: r['unitPath'] as string,
    limit,
    ...(from !== undefined && to !== undefined ? { range: { fromMs: from, toMs: to } } : {}),
    ...(r['termId'] === undefined ? {} : { termId: r['termId'] as string }),
    ...(r['weekKey'] === undefined ? {} : { weekKey: r['weekKey'] as string }),
    ...(r['afterId'] === undefined ? {} : { afterId: r['afterId'] as string }),
  };
}

export const requireRange = (i: ReportInput): Range => {
  if (i.range === undefined) throw invalidInput('This report needs a from and a to time.');
  return i.range;
};

/**
 * A unit admin's aggregate report: the role check, a refusal that is logged and returned, the
 * work, then ONE plain audit entry (no person is named, so there is no subject; R13-3).
 */
export async function aggregateRead<T>(
  rawCtx: unknown,
  input: ReportInput,
  scope: ReportScope,
  kind: string,
  work: (ctx: Ctx) => Promise<T>,
): Promise<ReadResult<T>> {
  const ctx = checkCtx(rawCtx);
  const denied = roleError(ctx, input.unitPath, 'unit_admin');
  if (denied)
    return refuse(scope, ctx, `${input.unitPath}/reports/${kind}`, REPORT_CATEGORIES, denied);
  const value = await work(ctx);
  const disclosure = {
    subjectIds: [],
    recipient: ctx.pid,
    recipientKind: 'school_official' as const,
    basis: 'legitimate_educational_interest' as const,
    purpose: 'review' as const,
    categories: REPORT_CATEGORIES,
  };
  const period = input.range
    ? `${input.range.fromMs}_${input.range.toMs}`
    : (input.termId ?? input.weekKey ?? 'none');
  await logRead(scope, ctx, `${input.unitPath}/reports/${kind}`, disclosure, { kind, period });
  return { ok: true, value };
}

/** One page of event IDs in the report's range, as many as the request's limit. */
export function eventPage(lister: EventLister, i: ReportInput) {
  return lister(i.unitPath, requireRange(i), i.afterId, i.limit);
}

/** Every event ID in the range; a range with more than `cap` events is refused, never cut off. */
export async function allEvents(
  lister: EventLister,
  i: ReportInput,
  cap: number,
): Promise<string[]> {
  const ids: string[] = [];
  let after: string | undefined;
  for (let n = 0; n <= cap; n += 1) {
    const page = await lister(i.unitPath, requireRange(i), after, 100);
    ids.push(...page.ids);
    if (ids.length > cap) throw tooLarge('report');
    if (page.next === undefined) return ids;
    after = page.next;
  }
  throw tooLarge('report');
}
