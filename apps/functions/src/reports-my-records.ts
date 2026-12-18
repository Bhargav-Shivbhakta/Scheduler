import { recordRead } from '@scheduler/engine-audit';
import { readOwnCheckin } from '@scheduler/engine-attendance';
import { BookingError } from '@scheduler/engine-booking';
import type { TxScope } from '@scheduler/engine-booking';
import { IdentityError } from '@scheduler/engine-identity';
import type { Ctx } from '@scheduler/engine-identity';
import { publishExport, toCsv } from '@scheduler/engine-reporting';
import { reportCopy } from '@scheduler/pack-proctoring';
import type { ExportStore } from '@scheduler/engine-reporting';
import { rec } from './api-docs';
import { readInput, startRead, workerUnits } from './api-common';
import type { ApiRuntimes } from './api-common';
import { ownRequests } from './api-requests';
import { walkInRows } from './reports-my-records-walkin';
import { orgPolicyOf } from './api-weeks';
import { exportRatePath } from './reports-export-rate';

export const MAX_RECORD_ROWS = 10_000;
export const RECORDS_EVERY_MS = 10 * 60_000;

/** Legal's notice row, word for word (TR §5.6); the trial line is added in a trial organization. */
export const NOTICE =
  'Your records from Quarters, created {created}. Hours here are not official; your HR timesheet is the record. To ask for a correction, contact your department coordinator.';
export const TRIAL_LINE = 'Trial data, deleted on {date}.';

export interface RecordsRuntimes extends ApiRuntimes {
  readonly store: ExportStore;
  readonly newId: () => string;
}

type Row = readonly (string | number | null)[];

const tooLarge = () =>
  new BookingError('EXPORT_TOO_LARGE', 'Your records are too large to download here.');

/** Every document of a collection, page by page; more than the row limit is refused, never cut. */
async function pages(scope: TxScope, path: string): Promise<{ id: string; data: unknown }[]> {
  const all: { id: string; data: unknown }[] = [];
  for (let afterId: string | undefined; ;) {
    const page = await scope.tx.listPage<unknown>(path, { limit: 200, afterId });
    all.push(...page);
    if (all.length > MAX_RECORD_ROWS) throw tooLarge();
    const last = page[page.length - 1];
    if (page.length < 200 || last === undefined) return all;
    afterId = last.id;
  }
}

const iso = (v: unknown) => new Date(v as number).toISOString();

async function personalRows(
  scope: TxScope,
  base: string,
): Promise<{ rows: Row[]; events: string[] }> {
  const rows: Row[] = [];
  const events = new Set<string>();
  for (const c of await pages(scope, `${base}/enrolmentConfirmations`)) {
    const d = rec(c.data, 'confirmation');
    rows.push(['not_enrolled_confirmation', c.id, String(d['confirmedAt']), null, null, 'yes']);
  }
  for (const b of await pages(scope, `${base}/booking`)) {
    const d = rec(b.data, 'booking');
    for (const o of (d['enrolledOfferingIds'] as string[]) ?? [])
      rows.push(['enrollment_match', o, null, null, null, 'yes']);
    for (const a of (d['assignments'] as Record<string, unknown>[]) ?? []) {
      const slot = String(a['slotPath']);
      rows.push([
        'shift',
        slot,
        iso(a['startsAt']),
        iso(a['endsAt']),
        a['minutes'] as number,
        'booked',
      ]);
      events.add(slot.split('/slots/')[0] as string);
    }
  }
  for (const w of await pages(scope, `${base}/ledgers`))
    for (const e of (rec(w.data, 'ledger')['entries'] as Record<string, unknown>[]) ?? [])
      rows.push([
        'hours',
        `${w.id} ${String(e['slotPath'])}`,
        null,
        null,
        e['minutes'] as number,
        'credit',
      ]);
  return { rows, events: [...events] };
}

async function checkinRows(ctx: Ctx, scope: TxScope, events: readonly string[]): Promise<Row[]> {
  const rows: Row[] = [];
  for (const e of events) {
    const own = await readOwnCheckin(ctx, scope.tx, e);
    if (own.row === undefined) continue;
    rows.push(['check_in', e, own.row.at, null, null, own.row.status]);
    const contest = own.row.contest;
    if (contest !== null)
      rows.push(['check_in_contest', e, contest.at, null, null, contest.reasonCode]);
  }
  return rows;
}

/** Own records only: confirmations, enrolment-match flags, shifts, hours, check-ins and requests. */
async function rowsOf(ctx: Ctx, scope: TxScope, rt: ApiRuntimes, unit: string): Promise<Row[]> {
  const mine = await personalRows(scope, `orgs/${ctx.orgId}/people/${ctx.pid}`);
  const requests = (await ownRequests(ctx, rt)).map((r): Row => [
    'over_20_request',
    r.id,
    String(r.doc['createdAt']),
    String(r.doc['expiresAt']),
    r.doc['requestedMinutes'] as number,
    String(r.doc['state']),
  ]);
  const walkIns = await walkInRows(ctx, scope, unit);
  return [...mine.rows, ...(await checkinRows(ctx, scope, mine.events)), ...walkIns, ...requests];
}

/** One export every 10 minutes per person, counted in their own server-only document. */
async function takeExport(scope: TxScope, ctx: Ctx, now: number): Promise<void> {
  const path = exportRatePath(ctx);
  const last = (await scope.tx.get<{ lastAt?: unknown }>(path))?.lastAt;
  if (typeof last === 'number' && now - last < RECORDS_EVERY_MS)
    throw new BookingError('RATE_LIMITED', 'Try again later.', undefined, {
      retryAfterMs: RECORDS_EVERY_MS - (now - last),
    });
  scope.tx.set(path, { lastAt: now });
}

/** "May 1, 2027 (America/Los_Angeles)": the deletion day in the organization's own time zone. */
function trialDate(iso: string, timeZone: string): string {
  const ms = Date.parse(iso);
  if (Number.isNaN(ms)) throw new BookingError('RECORD_INVALID', 'The trial record is not valid.');
  const day = new Intl.DateTimeFormat('en-US', { timeZone, dateStyle: 'medium' }).format(ms);
  return `${day} (${timeZone})`;
}

async function noticeRows(scope: TxScope, ctx: Ctx, now: number, hrLine: boolean): Promise<Row[]> {
  const org = await orgPolicyOf(scope.tx, ctx.orgId);
  const created = new Intl.DateTimeFormat('en-US', {
    timeZone: org.timeZone,
    dateStyle: 'medium',
    timeStyle: 'long',
  }).format(now);
  const lines = [NOTICE.replace('{created}', created)];
  const doc = rec(await scope.tx.get<unknown>(`orgs/${ctx.orgId}`), 'organization');
  if (doc['kind'] === 'trial') {
    const end = doc['trialEndsAt'];
    if (typeof end !== 'string')
      throw new BookingError('RECORD_INVALID', 'The trial record is not valid.');
    lines.push(TRIAL_LINE.replace('{date}', trialDate(end, org.timeZone)));
  }
  if (hrLine) lines.push(reportCopy().hrNote);
  return [[lines.join(' ')]];
}

/**
 * Callable `reports.myRecords` (R-API-008, FERPA inspection right): a CSV of the caller's own
 * records behind a link of at most 15 minutes. At most 10 000 rows; one every 10 minutes. The read
 * is logged as a `self` disclosure. The enrolment confirmations are included (TR-11).
 */
// @rule R-API-008
export async function reportsMyRecords(rawToken: unknown, data: unknown, rt: RecordsRuntimes) {
  readInput(data, []);
  const ctx = await startRead(rawToken, rt);
  const unit = workerUnits(ctx)[0];
  if (unit === undefined)
    throw new IdentityError('NOT_AUTHORIZED', 'You do not have access to this.');
  const file = await rt.booking.transact(async (scope) => {
    const now = scope.now().getTime();
    await takeExport(scope, ctx, now);
    const rows = await rowsOf(ctx, scope, rt, unit);
    if (rows.length > MAX_RECORD_ROWS) throw tooLarge();
    const header: Row = ['record', 'reference', 'starts_at', 'ends_at', 'minutes', 'status'];
    const disclosure = {
      subjectIds: [ctx.pid],
      recipient: ctx.pid,
      recipientKind: 'self',
      basis: 'own_record',
      purpose: 'export',
      categories: ['hours', 'attendance', 'bookings', 'enrolmentConfirmation'],
    } as const;
    await recordRead(scope.auditTx, ctx, `orgs/${ctx.orgId}/people/${ctx.pid}`, disclosure, scope);
    return {
      fileName: 'my-records.csv',
      objectName: `exports/${ctx.orgId}/${unit}/${rt.newId()}.csv`,
      text: toCsv([
        header,
        ...(await noticeRows(
          scope,
          ctx,
          now,
          rows.some((r) => r[0] === 'walk_in_not_approved'),
        )),
        ...rows,
      ]),
    };
  });
  return publishExport(file, rt.store, () => new Date());
}
