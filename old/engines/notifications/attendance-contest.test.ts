import { expect, it } from 'vitest';
import { consumeDomainEvent } from './consumer';
import { payloadOf } from './catalog.fakes';
import { render } from './render';
import { CONFIG, ORG, SLOT_PATH, World } from './testing.ports.fakes';
import type { OutboxDoc } from './types';

const deps = (w: World) => ({
  now: w.now,
  newId: w.newId,
  run: w.run,
  directory: w.directory,
  log: (m: string, d: object) => void w.logs.push([m, d]),
});
const emit = (w: World, type: string, payload: unknown, id: string) =>
  w.store.seed(`orgs/${ORG}/domainEvents/${id}`, { type, payload, at: 'x' });
const sent = (w: World) =>
  w
    .outbox()
    .map((m) => `${m.kind}>${m.recipientId}`)
    .sort();
const personalDoc = (kind: string): OutboxDoc =>
  ({
    kind,
    recipientId: 'pw1',
    data: { path: SLOT_PATH, outcome: 'present' },
  }) as unknown as OutboxDoc;
const CONTESTED = payloadOf('attendance.contested');
const consume = (w: World, id: string) => consumeDomainEvent(deps(w), ORG, id);
const byKind = (w: World, kind: string) => w.outbox().filter((m) => m.kind === kind);

it('[R-NOT-023] a contest tells the unit admins at once, reminds them at 3 days and 1 day, escalates at decide-by, and names no one', async () => {
  const w = new World();
  emit(w, 'attendance.contested', CONTESTED, 'c');
  await consume(w, 'c');
  expect(sent(w)).toEqual([
    'contest_decide_by>pa1',
    'contest_decide_by>pa1',
    'contest_escalated>po1',
    'contest_opened>pa1',
    'contest_overdue>pw1',
  ]);
  const times = byKind(w, 'contest_decide_by')
    .map((m) => m.sendAfter)
    .sort();
  expect(times).toEqual(['2027-03-17T20:00:00.000Z', '2027-03-19T20:00:00.000Z']);
  expect(byKind(w, 'contest_escalated')[0]?.sendAfter).toBe('2027-03-20T20:00:00.000Z');
  expect(byKind(w, 'contest_overdue')[0]?.sendAfter).toBe('2027-03-20T20:00:00.000Z');
  expect(
    JSON.stringify([...byKind(w, 'contest_opened'), ...byKind(w, 'contest_escalated')]),
  ).not.toContain('pw1');
  emit(w, 'attendance.contested', CONTESTED, 'c2');
  await consume(w, 'c2');
  expect(byKind(w, 'contest_decide_by')).toHaveLength(2);
});

it('[R-NOT-023] a contest opened inside 3 days of decide-by skips the reminders that are already past', async () => {
  const w = new World();
  w.clock = Date.parse('2027-03-19T00:00:00.000Z');
  emit(w, 'attendance.contested', CONTESTED, 'c');
  await consume(w, 'c');
  expect(byKind(w, 'contest_decide_by').map((m) => m.sendAfter)).toEqual([
    '2027-03-19T20:00:00.000Z',
  ]);
  w.clock = Date.parse('2027-03-21T00:00:00.000Z');
  emit(w, 'attendance.contested', { ...CONTESTED, path: `${CONTESTED['path']}x` }, 'c3');
  await consume(w, 'c3');
  expect(byKind(w, 'contest_decide_by')).toHaveLength(1);
});

it('[R-NOT-023] a correction tells the person the outcome and withdraws every open reminder, escalation and overdue notice', async () => {
  const w = new World();
  emit(w, 'attendance.contested', CONTESTED, 'c');
  emit(w, 'attendance.corrected', payloadOf('attendance.corrected'), 'k');
  await consume(w, 'c');
  await consume(w, 'k');
  for (const kind of ['contest_decide_by', 'contest_escalated', 'contest_overdue'])
    expect(
      byKind(w, kind).every((m) => m.status === 'cancelled'),
      kind,
    ).toBe(true);
  expect(byKind(w, 'contest_opened')[0]?.status).toBe('queued');
  const decided = byKind(w, 'contest_decided')[0];
  expect(decided?.recipientId).toBe('pw1');
  expect(decided?.data).toMatchObject({ outcome: 'present' });
});

it('[R-NOT-023] a host confirmation withdraws the open contest items too', async () => {
  const w = new World();
  emit(w, 'attendance.contested', CONTESTED, 'c');
  emit(w, 'attendance.checkedIn', payloadOf('attendance.checkedIn'), 'h');
  await consume(w, 'c');
  await consume(w, 'h');
  for (const kind of ['contest_decide_by', 'contest_escalated', 'contest_overdue'])
    expect(
      byKind(w, kind).every((m) => m.status === 'cancelled'),
      kind,
    ).toBe(true);
});

it('[R-NOT-023] each outcome has its own sentence, "upheld" is never shown, and an unknown outcome fails closed', () => {
  const w = new World();
  const decided = (outcome: string) =>
    render({
      doc: { ...personalDoc('contest_decided'), data: { path: SLOT_PATH, outcome } } as OutboxDoc,
      config: CONFIG,
      slots: w.slots,
    }).text;
  expect(decided('present')).toContain(
    'Your correction request was decided: you are now recorded as present.',
  );
  expect(decided('upheld')).toContain(
    'Your correction request was decided: the record stays as no check-in. This is not a timesheet and does not replace any university process.',
  );
  expect(decided('upheld')).not.toMatch(/Outcome|upheld/);
  expect(() => decided('other')).toThrow('outcome');
  const overdue = render({ doc: personalDoc('contest_overdue'), config: CONFIG }).text;
  expect(overdue).toContain(
    "Your correction request was not decided by its due date. Your record is unchanged, and nothing is decided automatically. Your organization's administrators have been told. If you have questions, contact your coordinator. This is not a timesheet and does not replace any university process.",
  );
});
