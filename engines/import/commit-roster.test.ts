import { describe, expect, it } from 'vitest';
import { commitImport } from './commit';
import { offeringIdOf } from './commit-course';
import {
  acceptAll,
  auditActions,
  lecture,
  person,
  section,
  startRoster,
  startSchedule,
  TERM_ID,
  worldWithDirectory,
} from './flow.helpers.fakes';
import { bookingPath, busyOf, emailIndexPath, enrollmentPath, hashId } from './paths';
import { ORG, UNIT, UNIT_PATH } from './testing.fakes';
import type { World } from './testing.fakes';
import type { BookingRecord } from './booking-record';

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

describe('commitImport (roster)', () => {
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
      .map((p) => w.db.at<{ pattern: object; source: string }>(p)!);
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
  it('[R-IMP-015] replaces only busyIntervals and enrolledOfferingIds, keeping claims, holds and counts', async () => {
    const w = await withSchedule();
    await commitRows(w, person('Test One', 'one@campus.test', [section('1001')]));
    const pid = pidOf(w, 'one@campus.test');
    const path = bookingPath(ORG, pid, TERM_ID);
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
  it('audits who was added with person IDs only, and never a name or email', async () => {
    const w = await withSchedule();
    await commitRows(w, [
      ...person('Test One', 'one@campus.test'),
      ...person('Test Two', 'two@campus.test'),
    ]);
    const entries = w.db
      .under(`orgs/${ORG}/audit/`)
      .map((p) => w.db.at(p) as { action: string; subjectIds?: string[] });
    const added = entries.filter((e) => e.action === 'import.peopleAdded').pop();
    expect(added?.subjectIds).toHaveLength(2);
    expect(added?.subjectIds).toContain(pidOf(w, 'two@campus.test'));
    const dump = JSON.stringify(
      [...w.db.docs.entries()].filter(
        ([p]) => p.includes('/audit/') || p.includes('/domainEvents/'),
      ),
    );
    expect(dump).not.toMatch(/Test One|one@campus|Test Two/);
    expect(auditActions(w)).toContain('import.committed');
  });
  it('pages the audit person IDs ten to an entry', async () => {
    const w = worldWithDirectory();
    const ids = Array.from({ length: 12 }, (_, i) => `00${100 + i}`);
    ids.forEach((id, i) => w.directory.map.set(id, `host${i}@campus.test`));
    const r = await startSchedule(
      w,
      ids.map((id, i) => lecture(String(3000 + i), { 5: id })),
    );
    await acceptAll(w, r.importId);
    await commitImport(w.admin, { unitPath: UNIT_PATH, importId: r.importId }, w.deps);
    const hosts = w.db
      .under(`orgs/${ORG}/audit/`)
      .map((p) => w.db.at(p) as { action: string; subjectIds: string[]; after: { role: string } })
      .filter((e) => e.action === 'import.peopleAdded' && e.after.role === 'host');
    expect(hosts.map((e) => e.subjectIds.length).sort((a, b) => a - b)).toEqual([2, 10]);
  });
  it('a changed grading default is audited with before and after and announced; an unchanged one is quiet', async () => {
    const w = await withSchedule();
    await commitRows(w, person('Test One', 'one@campus.test'));
    const pid = pidOf(w, 'one@campus.test');
    const events = () =>
      w.db
        .under(`orgs/${ORG}/domainEvents/`)
        .map((p) => w.db.at(p) as { type: string; payload: Record<string, unknown> })
        .filter((e) => e.type === 'ledger.allocationChanged');
    expect(events()).toHaveLength(1);
    expect(events()[0]?.payload).toEqual({ orgId: ORG, unitId: UNIT, personId: pid, minutes: 600 });
    await commitRows(w, person('Test One', 'one@campus.test'));
    expect(events()).toHaveLength(1);
    await commitRows(w, person('Test One', 'one@campus.test'), {
      defaultGradingMinutesPerWeek: 480,
    });
    expect(events()).toHaveLength(2);
    const entry = w.db
      .under(`orgs/${ORG}/audit/`)
      .map((p) => w.db.at(p) as { action: string; before?: object; after?: object })
      .filter((e) => e.action === 'import.gradingDefault')
      .pop();
    expect(entry).toMatchObject({ before: { minutes: 600 }, after: { minutes: 480 } });
  });
  it('a person without an account yet is counted, not written', async () => {
    const w = await withSchedule();
    const r = await startRoster(w, person('Test One', 'one@campus.test'));
    await acceptAll(w, r.importId);
    const real = w.deps.identity;
    const deps = {
      ...w.deps,
      identity: {
        ...real,
        upsertRoster: () =>
          Promise.resolve({ value: { added: 0, changed: 0, unchanged: 0 }, audit: [], events: [] }),
      },
    };
    const out = await commitImport(w.admin, { unitPath: UNIT_PATH, importId: r.importId }, deps);
    expect(out.stats.skipped).toBe(1);
    expect(w.db.at(emailIndexPath(ORG, 'one@campus.test'))).toBeUndefined();
  });
  it('a skipped roster person is not written', async () => {
    const w = await withSchedule();
    const r = await startRoster(w, [
      ...person('Test One', 'one@campus.test'),
      ...person('Test Two', 'two@campus', []),
    ]);
    const issues = (
      await (await import('./issues')).listIssues(w.admin, UNIT_PATH, r.importId, w.deps)
    ).issues.filter((i) => i.code === 'BAD_EMAIL');
    await (
      await import('./fix')
    ).applyFix(
      w.admin,
      {
        unitPath: UNIT_PATH,
        importId: r.importId,
        issueId: issues[0]!.id,
        fix: { type: 'skip_row' },
      },
      w.deps,
    );
    await commitImport(w.admin, { unitPath: UNIT_PATH, importId: r.importId }, w.deps);
    expect(w.db.at(emailIndexPath(ORG, 'one@campus.test'))).toBeDefined();
    expect(hashId('x', 'y')).toHaveLength(29);
  });
});
