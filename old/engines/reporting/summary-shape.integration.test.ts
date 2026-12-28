import { expect, it } from 'vitest';
import { unwrapRead } from './index';
import { must } from './testing.must';
import { COPY, ORG, admin, codeOf, fact, makeWorld } from './testing.fakes';
import { IN, at, facts, run } from './testing.summary';

it('[R-RPT-010] carries the notice and has no mismatch, score or punch field', async () => {
  const s = unwrapRead(await run(admin(), IN).out);
  expect(s.notice).toBe(COPY.notice);
  expect(Object.keys(s).sort()).toEqual([
    'banner',
    'endDate',
    'generatedAt',
    'generatedLabel',
    'monthKey',
    'notice',
    'people',
    'readyAt',
    'startDate',
    'unitId',
    'weekKey',
  ]);
  expect(Object.keys(must(s.people[0])).sort()).toEqual([
    'displayName',
    'month',
    'part',
    'personId',
    'rows',
    'totalHeadings',
    'totalsLabel',
  ]);
  expect(JSON.stringify(s)).not.toMatch(/mismatch|score|rank|punch|timesheet input/i);
});

it('[R-RPT-016] shows "No check-in recorded", never "no-show", and names the confirming role only', async () => {
  const s = unwrapRead(await run(admin(), IN).out);
  const rows = s.people.flatMap((p) => p.rows);
  expect(rows.map((r) => r.statusLabel)).toEqual([
    'Checked in',
    'No check-in recorded',
    'Corrected by admin',
  ]);
  expect(JSON.stringify(s)).not.toMatch(/no[- _]?show|absent/i);
  expect(rows[2]).toMatchObject({ method: 'By admin correction', confirmedBy: 'Admin' });
  expect(JSON.stringify(s)).not.toMatch(/admin_correction|"host"/);
});

it('[R-RPT-015] marks a row that can still change, and a row that changed after the summary was ready', async () => {
  const s = unwrapRead(await run(admin(), IN).out);
  const [a, b] = must(s.people[0]).rows;
  expect(a?.canChangeNote).toBeNull();
  expect(b?.canChangeNote).toBe('Can still change until 2027-04-30 10:00');
  const late = [fact({ changedAt: Date.parse(s.readyAt) + 1, startsAt: at(1) })];
  const u = unwrapRead(await run(admin(), IN, late).out);
  expect(u.people[0]?.rows[0]?.updatedNote).toMatch(/^Updated 2027-04-06 /);
  const early = [fact({ changedAt: Date.parse(s.readyAt) - 1, startsAt: at(1) })];
  expect(unwrapRead(await run(admin(), IN, early).out).people[0]?.rows[0]?.updatedNote).toBeNull();
});

it('shows a person whose access ended and refuses a summary that is too large', async () => {
  const w = makeWorld();
  w.store.seed(`orgs/${ORG}/people/w2`, { displayName: 'Blake Reed', status: 'removed' });
  const s = unwrapRead(await run(admin(), IN, facts(), w).out);
  expect(s.people.map((p) => p.personId)).toContain('w2');
  const many = Array.from({ length: 401 }, (_, i) => fact({ eventId: `x${i}`, startsAt: at(2) }));
  expect(await codeOf(run(admin(), IN, many).out)).toBe('TOO_LARGE');
});

it('refuses a bad request before anything is read', async () => {
  for (const bad of [
    null,
    { ...IN, personId: 'w1' },
    { ...IN, weekKey: '2027-W53' },
    { ...IN, monthKey: 'April' },
    { ...IN, unitPath: 'orgs/o1' },
  ]) {
    const { out, source } = run(admin(), bad);
    expect(await codeOf(out)).toBe('INVALID_INPUT');
    expect(source.calls).toEqual([]);
  }
  expect(await codeOf(run({ orgId: 'o1' }, IN).out)).toBe('INVALID_INPUT');
});

it('[R-RPT-015] a summary read before it is ready carries a Not final banner; after, none (L13-6)', async () => {
  const w = makeWorld();
  const before = unwrapRead(await run(admin(), IN, facts(), w).out);
  expect(before.banner).toBe('Not final. Ready on 2027-04-06.');
  w.clock = Date.parse(before.readyAt) + 1;
  expect(unwrapRead(await run(admin(), IN, facts(), w).out).banner).toBeNull();
});

it('[R-RPT-010] totals are headed "so far" until the part closes the month, then "all of" (L13-5)', async () => {
  const s = unwrapRead(await run(admin(), IN).out);
  expect(must(s.people[0]).totalHeadings).toEqual({
    part: 'Scheduled minutes, this part',
    partCheckedIn: 'Scheduled minutes of shifts with a check-in, this part',
    month: 'Scheduled minutes, April 2027 so far',
    monthCheckedIn: 'Scheduled minutes of shifts with a check-in, April 2027 so far',
  });
  const end = unwrapRead(
    await run(admin(), { ...IN, weekKey: '2027-W17', monthKey: '2027-04' }, [
      fact({
        personId: 'w1',
        startsAt: Date.UTC(2027, 3, 29, 17, 0),
        endsAt: Date.UTC(2027, 3, 29, 19, 0),
      }),
    ]).out,
  );
  expect(must(end.people[0]).totalHeadings.month).toBe('Scheduled minutes, all of April 2027');
  expect(must(end.people[0]).totalHeadings.monthCheckedIn).toBe(
    'Scheduled minutes of shifts with a check-in, all of April 2027',
  );
});

it('[R-RPT-010] a row holds only the listed fields', async () => {
  const s = unwrapRead(await run(admin(), IN).out);
  expect(Object.keys(must(must(s.people[0]).rows[0])).sort()).toEqual([
    'canChangeNote',
    'checkedInAt',
    'confirmedBy',
    'course',
    'date',
    'method',
    'minutes',
    'scheduledEnd',
    'scheduledStart',
    'status',
    'statusLabel',
    'title',
    'updatedNote',
  ]);
});
