import { expect, it } from 'vitest';
import { E1, T0, world } from './host-kit';

const MIN = 60_000;
const mark = (ids: string[], reasonCode = 'device_problem') =>
  ({ eventPath: E1, personIds: ids, reasonCode }) as never;

it('[R-UX-063] Mark present records the person; a second tap returns the first record', async () => {
  const w = world();
  const a = await w.call('attendance.confirm', mark(['p-ava']));
  expect(a.records[0]).toMatchObject({ personId: 'p-ava', existing: false, byCode: false });
  w.at(T0 + 5_000);
  const b = await w.call('attendance.confirm', mark(['p-ava']));
  expect(b.records[0]).toMatchObject({
    existing: true,
    confirmedAt: a.records[0]?.confirmedAt,
    checkinPath: a.records[0]?.checkinPath,
  });
  const view = await w.call('attendance.hostView', { eventPath: E1 });
  const ava = view.assignees.find((p) => p.personId === 'p-ava');
  expect(ava).toMatchObject({ status: 'checked_in' });
  expect(ava?.afterStart).toBeUndefined();
});

it('[R-UX-063] allows 1 to 40 people, a fixed reason, and no "mark all"', async () => {
  const w = world();
  expect(await w.code('attendance.confirm', mark([]))).toBe('INVALID_INPUT');
  expect(
    await w.code('attendance.confirm', mark(Array.from({ length: 41 }, (_, i) => `p${i}`))),
  ).toBe('INVALID_INPUT');
  expect(await w.code('attendance.confirm', mark(['p-ava'], 'because'))).toBe('INVALID_INPUT');
  expect(await w.code('attendance.confirm', mark(['p-zed']))).toBe('NOT_AUTHORIZED');
});

it('[R-UX-063] Undo works for 10 s by server time plus 2 s of network, then UNDO_EXPIRED', async () => {
  const w = world();
  const { records } = await w.call('attendance.confirm', mark(['p-ava']));
  const path = records[0]?.checkinPath ?? '';
  w.at(T0 + 11_999);
  expect(await w.call('attendance.unconfirm', { checkinPath: path })).toEqual({ undone: true });
  const view = await w.call('attendance.hostView', { eventPath: E1 });
  expect(view.assignees.find((p) => p.personId === 'p-ava')?.status).toBe('assigned');
  const late = world();
  const again = await late.call('attendance.confirm', mark(['p-ben']));
  late.at(T0 + 12_000);
  expect(
    await late.code('attendance.unconfirm', { checkinPath: again.records[0]?.checkinPath ?? '' }),
  ).toBe('UNDO_EXPIRED');
});

it('[R-UX-063] undo after undo is a no-op; a second tap of Mark present after undo marks again', async () => {
  const w = world();
  const { records } = await w.call('attendance.confirm', mark(['p-ava']));
  const checkinPath = records[0]?.checkinPath ?? '';
  await w.call('attendance.unconfirm', { checkinPath });
  expect(await w.call('attendance.unconfirm', { checkinPath })).toEqual({ undone: true });
  const re = await w.call('attendance.confirm', mark(['p-ava']));
  expect(re.records[0]?.existing).toBe(false);
});

it('[R-UX-063] undo works only for the host who marked, never a co-host', async () => {
  const w = world({ scenarios: ['hostCoHost'] });
  const view = await w.call('attendance.hostView', { eventPath: E1 });
  expect(view.assignees[0]?.checkinPath).toBeUndefined();
  expect(await w.code('attendance.unconfirm', { checkinPath: `${E1}/records/p-ava` })).toBe(
    'NOT_AUTHORIZED',
  );
  expect(
    await w.code('attendance.unconfirm', {
      checkinPath: 'orgs/o1/units/u1/events/zzz/records/p-ava',
    }),
  ).toBe('NOT_AUTHORIZED');
});

it('[R-UX-063] the ISA got there first: Mark present returns their own check-in, not a host record', async () => {
  const w = world();
  const ava = w.server.host.events[0]?.assignees[0];
  if (ava)
    Object.assign(ava, {
      status: 'checked_in',
      method: 'code',
      at: new Date(T0).toISOString(),
      confirmedAt: T0,
    });
  const out = await w.call('attendance.confirm', mark(['p-ava']));
  expect(out.records[0]).toMatchObject({ existing: true, byCode: true });
});

it('[R-UX-063] Mark present works until the exam end plus 24 h, then WINDOW_CLOSED; before the open it is refused', async () => {
  const w = world();
  w.at(T0 + 10 * MIN + 2 * 60 * MIN + 24 * 60 * MIN - 1);
  expect(await w.code('attendance.confirm', mark(['p-ava']))).toBe('OK');
  w.at(T0 + 10 * MIN + 2 * 60 * MIN + 24 * 60 * MIN);
  expect(await w.code('attendance.confirm', mark(['p-ben']))).toBe('WINDOW_CLOSED');
  const early = world();
  early.at(T0 - 6 * MIN);
  expect(await early.code('attendance.confirm', mark(['p-ava']))).toBe('CHECKIN_NOT_OPEN');
});

it('[R-UX-066] when nothing ran, every ISA reads "not run"; marking anyone present first counts as run', async () => {
  const w = world();
  w.at(T0 + 21 * MIN);
  const none = await w.call('attendance.hostView', { eventPath: E1 });
  expect(none.window.state).toBe('not_run');
  expect(none.assignees.map((a) => a.status)).toEqual(['not_run', 'not_run', 'not_run']);
  const ran = world();
  await ran.call('attendance.confirm', mark(['p-ava']));
  ran.at(T0 + 21 * MIN);
  const view = await ran.call('attendance.hostView', { eventPath: E1 });
  expect(view.window.state).toBe('closed');
  expect(view.assignees.map((a) => a.status)).toEqual(['checked_in', 'no_check_in', 'no_check_in']);
});

it("[R-UX-066] confirm attendance: Was here marks present; Wasn't here changes nothing; closes at end + 24 h", async () => {
  const w = world({ scenarios: ['hostNotRun'] });
  const E5 = 'orgs/o1/units/u1/events/h5';
  const out = await w.call('attendance.confirmNotRun', {
    eventPath: E5,
    answers: [
      { personId: 'p-dev', answer: 'present' },
      { personId: 'p-eli', answer: 'absent' },
    ],
  });
  expect(out.recorded).toBe(2);
  const view = await w.call('attendance.hostView', { eventPath: E5 });
  expect(view.assignees.map((a) => a.status)).toEqual(['checked_in', 'not_run']);
  expect(await w.code('attendance.confirmNotRun', { eventPath: E5, answers: [] })).toBe(
    'INVALID_INPUT',
  );
  expect(
    await w.code('attendance.confirmNotRun', {
      eventPath: E1,
      answers: [{ personId: 'p-ava', answer: 'present' }],
    }),
  ).toBe('SLOT_STATE');
  w.at(T0 + 2 * 24 * 60 * MIN);
  expect(
    await w.code('attendance.confirmNotRun', {
      eventPath: E5,
      answers: [{ personId: 'p-eli', answer: 'present' }],
    }),
  ).toBe('WINDOW_CLOSED');
});
