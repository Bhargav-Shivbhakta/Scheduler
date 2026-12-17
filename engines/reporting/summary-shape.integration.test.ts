import { expect, it } from 'vitest';
import { unwrapRead } from './index';
import { must } from './testing.must';
import { COPY, ORG, admin, codeOf, fact, makeWorld } from './testing.fakes';
import { IN, at, facts, run } from './testing.summary';

it('[R-RPT-010] carries the notice, has no mismatch, score or punch field, and only the listed row fields', async () => {
  const s = unwrapRead(await run(admin(), IN).out);
  expect(s.notice).toBe(COPY.notice);
  expect(Object.keys(s).sort()).toEqual([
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
    'totalsLabel',
  ]);
  expect(Object.keys(must(must(s.people[0]).rows[0])).sort()).toEqual([
    'canChangeNote',
    'checkedInAt',
    'confirmedByRole',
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
  expect(rows[2]).toMatchObject({ method: 'admin_correction', confirmedByRole: 'admin' });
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
