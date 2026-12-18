import {
  offeringsWithoutEvents,
  coverage,
  deleteExpiredExports,
  forecast,
  hoursExport,
  isReportingError,
  mySummary,
  noteSummaryUpdated,
  orgUnitTotals,
  overCapList,
  publishExport,
  runReadyJob,
  unwrapRead,
  weeklySummary,
  weeklySummaryCsv,
} from '@scheduler/engine-reporting';
import type {
  EventLister,
  ExportStore,
  ReadyRuntime,
  ReadySource,
  ReportCopy,
  ReportScope,
  ReportingErrorCode,
  ShiftSource,
} from '@scheduler/engine-reporting';
import type { Ctx, TrialOffFeature } from '@scheduler/engine-identity';
import { callableCode } from './identity-handlers';
import type { Runtime } from './identity-handlers';
import { sessionWithTrialOff } from './trial-features';
import { boundOverCapSource } from './reports-overcap-source';

/** One report transaction: Booking's scope plus the Hours view of the same transaction. */
export interface ReportRuntime {
  transact<T>(fn: (scope: ReportScope) => Promise<T>): Promise<T>;
  snapshot<T>(
    fn: (reader: { get<D>(path: string): Promise<D | undefined> }) => Promise<T>,
  ): Promise<T>;
}

export interface ReportRuntimes {
  readonly identity: Runtime;
  readonly report: ReportRuntime;
  readonly source: ShiftSource;
  readonly events: EventLister;
  readonly store: ExportStore;
  readonly copy: ReportCopy;
  readonly newId: () => string;
}

const CODES = {
  INVALID_INPUT: 'invalid-argument',
  RECORD_INVALID: 'internal',
  TOO_LARGE: 'failed-precondition',
  STORE_FAILED: 'internal',
} as const satisfies Record<ReportingErrorCode, string>;

/** Maps an engine error to a callable error; a stored-record failure never shows more than a sentence. */
export function reportsCallableCode(error: unknown) {
  if (isReportingError(error)) {
    const hidden = error.code === 'RECORD_INVALID' || error.code === 'STORE_FAILED';
    const message = hidden ? 'Something went wrong. Try again.' : error.message;
    return { code: CODES[error.code], message, appCode: error.code };
  }
  return callableCode(error);
}

const session = (rawToken: unknown, rt: ReportRuntimes, feature?: TrialOffFeature): Promise<Ctx> =>
  rt.identity.transact((deps) => sessionWithTrialOff(rawToken, deps, feature));

const unitName = async (s: ReportScope, path: string): Promise<string> => {
  const doc = await s.tx.get<{ name?: unknown }>(path);
  if (typeof doc?.name !== 'string') throw new Error('unit');
  return doc.name;
};

/** `reports.weeklySummary`: a unit admin's audited read (R13-3); the data leaves only after the commit. */
export async function reportsWeeklySummary(rawToken: unknown, data: unknown, rt: ReportRuntimes) {
  const ctx = await session(rawToken, rt);
  const deps = { source: rt.source, copy: rt.copy };
  return unwrapRead(await rt.report.transact((s) => weeklySummary(ctx, data, s, deps)));
}

/** `reports.mySummary`: the worker's own summary, the same rows (R13-2 c). */
export async function reportsMySummary(rawToken: unknown, data: unknown, rt: ReportRuntimes) {
  const ctx = await session(rawToken, rt);
  const deps = { source: rt.source, copy: rt.copy };
  return unwrapRead(await rt.report.transact((s) => mySummary(ctx, data, s, deps)));
}

/** `reports.weeklySummaryCsv`: the file is stored and linked only after the read is committed. */
export async function reportsWeeklySummaryCsv(
  rawToken: unknown,
  data: unknown,
  rt: ReportRuntimes,
) {
  const ctx = await session(rawToken, rt, 'csvExport');
  const deps = { source: rt.source, copy: rt.copy, fileId: rt.newId() };
  const file = unwrapRead(await rt.report.transact((s) => weeklySummaryCsv(ctx, data, s, deps)));
  return publishExport(file, rt.store, () => new Date());
}

const unitDeps = (rt: ReportRuntimes) => ({ events: rt.events, notice: rt.copy.notice });
const hoursDeps = (rt: ReportRuntimes, fileId: string) => ({ copy: rt.copy, unitName, fileId });

export async function reportsCoverage(rawToken: unknown, data: unknown, rt: ReportRuntimes) {
  const ctx = await session(rawToken, rt);
  return unwrapRead(await rt.report.transact((s) => coverage(ctx, data, s, unitDeps(rt))));
}

export async function reportsForecast(rawToken: unknown, data: unknown, rt: ReportRuntimes) {
  const ctx = await session(rawToken, rt);
  return unwrapRead(await rt.report.transact((s) => forecast(ctx, data, s, unitDeps(rt))));
}

export async function reportsNoExams(rawToken: unknown, data: unknown, rt: ReportRuntimes) {
  const ctx = await session(rawToken, rt);
  return unwrapRead(
    await rt.report.transact((s) =>
      offeringsWithoutEvents(ctx, data, s, { ...unitDeps(rt), skipField: 'noExams' }),
    ),
  );
}

export async function reportsOverCap(rawToken: unknown, data: unknown, rt: ReportRuntimes) {
  const ctx = await session(rawToken, rt);
  return unwrapRead(
    await rt.report.transact((s) =>
      overCapList(ctx, data, s, { notice: rt.copy.notice, source: boundOverCapSource }),
    ),
  );
}

/**
 * `reports.hours`: a unit path gives a unit admin this unit's hours as a CSV file behind a short-lived
 * link (same rules as the summary file); an organization path gives an
 * organization admin unit totals only, never a person's row (R13-4).
 */
export async function reportsHours(rawToken: unknown, data: unknown, rt: ReportRuntimes) {
  const org = typeof data === 'object' && data !== null && 'orgPath' in data;
  // The unit file is a CSV of people's hours: refused in a trial org (T-71, T-83).
  const ctx = await session(rawToken, rt, org ? undefined : 'csvExport');
  if (org)
    return unwrapRead(
      await rt.report.transact((s) =>
        orgUnitTotals(ctx, data, s, { events: rt.events, notice: rt.copy.notice }),
      ),
    );
  const deps = hoursDeps(rt, rt.newId());
  const file = unwrapRead(await rt.report.transact((s) => hoursExport(ctx, data, s, deps)));
  return publishExport(file, rt.store, () => new Date());
}

const readyRuntime = (rt: ReportRuntime): ReadyRuntime => ({
  transact: (fn) => rt.transact(fn),
  snapshot: (fn) => rt.snapshot(fn),
});

/** The scheduled job that tells coordinators a summary is ready (R-RPT-006). */
export function runSummaryReady(source: ReadySource, rt: ReportRuntime, now: () => Date) {
  const runtime = readyRuntime(rt);
  return runReadyJob(source, runtime, now);
}

/** The scheduled job that deletes exports after 24 hours (R13-5 a). */
export function runExportCleanup(store: ExportStore, rt: ReportRuntime, now: () => Date) {
  return deleteExpiredExports(store, { transact: (fn) => rt.transact(fn) }, now);
}

type DomainEventDoc = Readonly<Partial<Record<'type' | 'payload', unknown>>>;

/**
 * The consumer: when a check-in changes (a correction, or a host confirmation) it asks Reporting
 * to send the one "updated" notice for the unit and part if that summary was already ready.
 */
export async function consumeForReports(
  orgId: string,
  doc: DomainEventDoc,
  rt: ReportRuntime,
  now: () => Date,
): Promise<'ignored' | 'applied'> {
  const p = (typeof doc.payload === 'object' && doc.payload !== null ? doc.payload : {}) as Record<
    string,
    unknown
  >;
  const relevant =
    doc.type === 'attendance.corrected' ||
    (doc.type === 'attendance.checkedIn' && p['method'] === 'host');
  const eventPath = p['eventPath'];
  if (!relevant || typeof eventPath !== 'string' || !eventPath.startsWith(`orgs/${orgId}/units/`))
    return 'ignored';
  const event = await rt.snapshot((r) => r.get<{ startsAt?: unknown }>(eventPath));
  const startsAt = typeof event?.startsAt === 'string' ? Date.parse(event.startsAt) : Number.NaN;
  if (Number.isNaN(startsAt)) return 'ignored';
  const unitPath = eventPath.split('/events/')[0] as string;
  const runtime = readyRuntime(rt);
  await noteSummaryUpdated(runtime, unitPath, startsAt, now);
  return 'applied';
}
