import { must } from './fixtures.fakes';
import { expect, it } from 'vitest';
import { commitImport } from './commit';
import { offeringIdOf } from './commit-course';
import {
  acceptAll,
  lecture,
  person,
  section,
  startRoster,
  startSchedule,
  TERM_ID,
  worldWithDirectory,
} from './flow.helpers.fakes';
import { bookingPath, busyOf, emailIndexPath, enrollmentPath } from './paths';
import { ORG, UNIT, UNIT_PATH } from './testing.fakes';
import type { World } from './testing.fakes';
import type { BookingDoc as BookingRecord } from '../booking';

export async function commitRows(
  w: World,
  rows: readonly (readonly string[])[],
  extra: Record<string, unknown> = {},
  confirm: Record<string, unknown> = {},
) {
  const r = await startRoster(w, rows, extra);
  expect(await acceptAll(w, r.importId)).toBe(0);
  return commitImport(w.admin, { unitPath: UNIT_PATH, importId: r.importId, ...confirm }, w.deps);
}
const pidOf = (w: World, email: string): string =>
  (w.db.at<{ pid: string }>(emailIndexPath(ORG, email)) as { pid: string }).pid;
const booking = (w: World, email: string): BookingRecord =>
  w.db.at<BookingRecord>(bookingPath(ORG, pidOf(w, email), TERM_ID)) as BookingRecord;

async function withSchedule(): Promise<World> {
  const w = worldWithDirectory();
  w.db.now = new Date('2027-02-01T12:00:00.000Z');
  const r = await startSchedule(w, [
    lecture('1001'),
    lecture('1002', { 6: 'TTh', 7: '01:00 PM', 8: '02:15 PM', 5: '0023456' }),
  ]);
  await acceptAll(w, r.importId);
  await commitImport(w.admin, { unitPath: UNIT_PATH, importId: r.importId }, w.deps);
  return w;
}

it('[R-IMP-013] creates workers, enrollments for platform sections and busy time for every section', async () => {
  const w = await withSchedule();
  const out = await commitRows(w, [
    ...person('Test One', 'one@campus.test', [
      section('1001'),
      section('5555', 'F', '01:00 PM', '03:50 PM'),
    ]),
    ...person('Test Two', 'two@campus.test'),
  ]);
  expect(out.stats).toMatchObject({ added: 2 });
  const pid = pidOf(w, 'one@campus.test');
  expect(w.db.at(`${UNIT_PATH}/memberships/${pid}`)).toMatchObject({
    roles: ['worker'],
    active: true,
    defaultGradingMinutesPerWeek: 600,
  });
  const offId = offeringIdOf(TERM_ID, 'c|1001');
  expect(w.db.at(enrollmentPath(ORG, pid, offId))).toMatchObject({
    offeringId: offId,
    unitId: UNIT,
    termId: TERM_ID,
  });
  expect(w.db.under(`orgs/${ORG}/people/${pid}/enrollments`)).toHaveLength(1);
  const busy = w.db
    .under(`${busyOf(ORG, pid)}/`)
    .map((p) => must(w.db.at<{ pattern: object; source: string }>(p)));
  expect(busy.map((b) => b.source)).toEqual(['roster', 'roster', 'roster']);
  expect(booking(w, 'one@campus.test').enrolledOfferingIds).toEqual([offId]);
  expect(booking(w, 'one@campus.test').busyIntervals).toHaveLength(3);
  expect(booking(w, 'two@campus.test')).toMatchObject({
    assignments: [],
    enrolledOfferingIds: [],
    busyIntervals: [],
    version: 1,
  });
});
it("[R-IMP-007] a lab or other non-lecture section of the platform still blocks the worker's time", async () => {
  const w = worldWithDirectory();
  w.db.now = new Date('2027-02-01T12:00:00.000Z');
  const r = await startSchedule(w, [
    lecture('2001', { 4: 'LAB', 6: 'Tu', 7: '02:00 PM', 8: '04:50 PM' }),
  ]);
  await acceptAll(w, r.importId);
  await commitImport(w.admin, { unitPath: UNIT_PATH, importId: r.importId }, w.deps);
  await commitRows(w, person('Test One', 'one@campus.test', [section('2001')]));
  expect(booking(w, 'one@campus.test').busyIntervals).toEqual([
    { kind: 'weekly', isoWeekday: 2, startMinute: 840, endMinute: 1010 },
  ]);
});
it('[R-IMP-016] busy time is a weekly pattern, never expanded dates, and the record stays small', async () => {
  const w = await withSchedule();
  const many = Array.from({ length: 12 }, (_, i) =>
    section(
      String(6000 + i),
      'MTWThF'.slice(0, 5),
      `0${(i % 8) + 1}:00 AM`,
      `0${(i % 8) + 1}:50 AM`,
    ),
  );
  await commitRows(w, person('Test One', 'one@campus.test', many));
  const rec = booking(w, 'one@campus.test');
  expect(rec.busyIntervals.every((b) => b.kind === 'weekly')).toBe(true);
  expect(rec.busyIntervals.length).toBeLessThanOrEqual(40);
  expect(JSON.stringify(rec).length).toBeLessThan(100_000);
});
const claim = {
  slotPath: 'orgs/o1/units/u1/events/e1/slots/s1',
  unitId: UNIT,
  eventId: 'e1',
  startsAt: 1,
  endsAt: 2,
  minutes: 90,
  bufferMinutes: 15,
  eventVersion: 1,
};

it('[R-IMP-015] replaces only busyIntervals and enrolledOfferingIds, keeping claims, holds and counts', async () => {
  const w = await withSchedule();
  await commitRows(w, person('Test One', 'one@campus.test', [section('1001')]));
  const pid = pidOf(w, 'one@campus.test');
  const path = bookingPath(ORG, pid, TERM_ID);
  const mine = {
    ...booking(w, 'one@campus.test'),
    assignments: [claim],
    pendingSurveyCount: 2,
    holdsToday: 1,
    holdsDayKey: '2027-02-01',
    activeHold: { slotPath: 'x', until: 5 },
  };
  w.db.seed(path, mine);
  w.db.seed(`${busyOf(ORG, pid)}/self1`, {
    source: 'self',
    pattern: { kind: 'once', startsAt: 10, endsAt: 20 },
  });
  await commitRows(w, person('Test One', 'one@campus.test', [section('1002')]));
  const after = booking(w, 'one@campus.test');
  expect(after).toMatchObject({
    assignments: [claim],
    pendingSurveyCount: 2,
    holdsToday: 1,
    holdsDayKey: '2027-02-01',
    activeHold: { slotPath: 'x', until: 5 },
    version: mine.version + 1,
  });
  expect(after.enrolledOfferingIds).toEqual([offeringIdOf(TERM_ID, 'c|1002')]);
  expect(after.busyIntervals).toEqual(
    expect.arrayContaining([{ kind: 'once', startsAt: 10, endsAt: 20 }]),
  );
  expect(w.db.at(`${busyOf(ORG, pid)}/self1`)).toBeDefined();
});
it('[R-IMP-018] re-importing a roster changes nothing twice and drops busy blocks of removed sections', async () => {
  const w = await withSchedule();
  await commitRows(
    w,
    person('Test One', 'one@campus.test', [
      section('1001'),
      section('5555', 'F', '01:00 PM', '03:50 PM'),
    ]),
  );
  const pid = pidOf(w, 'one@campus.test');
  expect(w.db.under(`${busyOf(ORG, pid)}/`)).toHaveLength(3);
  const people = w.db.under(`orgs/${ORG}/people/`).length;
  await commitRows(w, person('Test One', 'one@campus.test', [section('1001')]));
  expect(w.db.under(`${busyOf(ORG, pid)}/`)).toHaveLength(2);
  expect(w.db.under(`orgs/${ORG}/people/`).length).toBeLessThan(people);
  expect(booking(w, 'one@campus.test').version).toBe(2);
});
it('stores a course outside the platform only as busy time, with no course identity', async () => {
  const w = await withSchedule();
  await commitRows(
    w,
    person('Test One', 'one@campus.test', [section('7777', 'W', '06:00 PM', '08:45 PM')]),
  );
  const pid = pidOf(w, 'one@campus.test');
  expect(w.db.under(`orgs/${ORG}/people/${pid}/enrollments`)).toEqual([]);
  const dump = JSON.stringify(w.db.under(`${busyOf(ORG, pid)}/`).map((p) => w.db.at(p)));
  expect(dump).not.toContain('7777');
  expect(JSON.stringify(booking(w, 'one@campus.test'))).not.toContain('7777');
});
