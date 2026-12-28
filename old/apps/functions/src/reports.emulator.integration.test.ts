import type { Ctx } from '@scheduler/engine-identity';
import { reportCopy } from '@scheduler/pack-proctoring';
import { describe, expect, it } from 'vitest';
import { createShiftSource } from './attendance-summary-source';
import { reportsWeeklySummary } from './reports-handlers';
import type { ReportRuntimes } from './reports-handlers';
import { firestoreEventLister, firestoreReadySource, realReportRuntime } from './reports-wiring';
import { runSummaryReady } from './reports-handlers';
import { database } from './slots-emulator.fakes';

// Runs against the Firestore emulator (`pnpm test:rules`), never in the plain unit run.
const ORG = 'orgs/orep';
const UNIT = `${ORG}/units/u1`;
const EVENT = `${UNIT}/events/e1`;
const START = Date.UTC(2027, 2, 30, 17, 0);
const iso = (ms: number) => new Date(ms).toISOString();
const admin: Ctx = { orgId: 'orep', pid: 'a1', oa: false, units: { u1: ['unit_admin'] } };

async function seed(): Promise<void> {
  const db = database();
  await db.recursiveDelete(db.doc(ORG));
  const put = (path: string, data: object) => db.doc(path).set(data);
  await seedUnit(put);
  await seedShift(put);
}

type Put = (path: string, data: object) => Promise<unknown>;

async function seedUnit(put: Put): Promise<void> {
  await put(ORG, { status: 'active' });
  await put(`${ORG}/public/profile`, { name: 'Org', timezone: 'America/Los_Angeles' });
  await put(`${ORG}/policy/current`, {
    softWeeklyMinutes: 1200,
    hardWorkWeeklyMinutes: 1200,
    workweekStartDay: 1,
  });
  await put(UNIT, { name: 'Computer Science', status: 'active' });
  await put(`${ORG}/people/w1`, { displayName: 'Avery Quinn', status: 'active' });
  await put(`${UNIT}/offerings/off1`, { termId: 't1', subject: 'CS', catalog: '160' });
}

async function seedShift(put: Put): Promise<void> {
  await put(EVENT, {
    offeringId: 'off1',
    kind: 'Midterm 2',
    status: 'locked',
    startsAt: iso(START),
    endsAt: iso(START + 6_600_000),
    unitId: 'u1',
  });
  await seedSlot(put);
}

async function seedSlot(put: Put): Promise<void> {
  await put(`${EVENT}/slots/s1`, {
    state: 'checked_in',
    unitId: 'u1',
    eventId: 'e1',
    offeringId: 'off1',
    startsAt: iso(START),
    endsAt: iso(START + 6_600_000),
    locationIds: [],
    held: false,
    creditMinutes: 150,
    closeOutBlocked: false,
    checkInClosesAt: iso(START + 600_000),
    version: 3,
    createdAt: iso(START),
    updatedAt: iso(START),
    updatedBy: 'system',
  });
  await put(`${EVENT}/slots/s1/private/assignment`, {
    assigneeId: 'w1',
    hostIds: ['h1'],
    claimedAt: iso(START),
  });
  await seedCheckin(put);
}

async function seedCheckin(put: Put): Promise<void> {
  await put(`${UNIT}/checkins/e1_w1`, {
    eventId: 'e1',
    personId: 'w1',
    unitId: 'u1',
    hostIds: ['h1'],
    status: 'present',
    method: 'code',
    at: iso(START - 600_000),
    hostConfirmedAt: null,
    confirmedBy: null,
    reasonCode: null,
    firstCodeShownAt: null,
    contest: null,
    correction: null,
    updatedAt: iso(START),
    updatedBy: 'system',
  });
}

function runtimes(): ReportRuntimes {
  const events = firestoreEventLister();
  return {
    identity: { transact: () => Promise.resolve(admin) } as never,
    report: realReportRuntime(),
    source: createShiftSource(events),
    events,
    store: undefined as never,
    copy: reportCopy('Scheduler'),
    newId: () => 'f1',
  };
}

describe('reports in Firestore', () => {
  it('[R-RPT-013] a weekly summary reads the unit from Firestore and commits one disclosure naming each worker', async () => {
    await seed();
    const summary = await reportsWeeklySummary(
      't',
      { unitPath: UNIT, weekKey: '2027-W13', monthKey: '2027-03' },
      runtimes(),
    );
    expect(summary.people.map((p) => [p.personId, p.rows[0]?.statusLabel])).toEqual([
      ['w1', 'Checked in'],
    ]);
    const audit = (
      await database().collection(`${ORG}/audit`).where('action', '==', 'read').get()
    ).docs.map((d) => d.data());
    const mine = audit.filter((a) => a['purpose'] === 'timesheet_review');
    expect(mine).toHaveLength(1);
    expect(mine[0]).toMatchObject({
      subjectIds: ['w1'],
      recipientKind: 'school_official',
      actorId: 'a1',
    });
  }, 60_000);

  it('[R-RPT-006] the ready job writes one event for the unit and part, and a second run writes none', async () => {
    await seed();
    const rt = realReportRuntime();
    const at = () => new Date(Date.UTC(2027, 3, 2, 8, 0));
    const first = await runSummaryReady(firestoreReadySource(), rt, at);
    const second = await runSummaryReady(firestoreReadySource(), rt, at);
    expect(first.emitted).toBeGreaterThanOrEqual(1);
    expect(second.emitted).toBe(0);
    const events = (
      await database()
        .collection(`${ORG}/domainEvents`)
        .where('type', '==', 'report.weeklySummaryReady')
        .get()
    ).docs;
    expect(events.map((d) => d.id)).toEqual(['rr_2027-W13_2027-03_u1']);
  }, 60_000);
});
