import { expect, it } from 'vitest';
import { initialState } from './seed';
import { contest } from './other';
import { make, E } from './test-kit';

const confirm = {
  reasonCode: 'other',
  otherCampusJob: 'no',
  confirmedMaxGradingMinutes: 720,
  confirmationTextVersion: 'worker-v1',
} as const;

type Mine = { slots: { slotPath: string; state: string }[]; outcomes: { kind: string }[] };
const mine = async (s: ReturnType<typeof make>) => (await s.call('slots.listMine', {})) as Mine;

it('lists ended over-20 requests, a missed check-in and a moved shift when asked to', async () => {
  const server = make({ scenarios: ['outcomes', 'nocheckin', 'moved'] });
  const data = await mine(server);
  expect(data.outcomes.map((o) => o.kind)).toEqual(['approved', 'declined', 'expired']);
  expect(data.slots.map((s) => s.state)).toEqual(expect.arrayContaining(['no_checkin', 'moved']));
});

it('releasing a moved shift removes it and is not a late drop', async () => {
  const server = make({ scenarios: ['moved'] });
  const slotPath = `${E}/mv/slots/mine`;
  expect(await server.call('slots.resolveMove', { slotPath, choice: 'release' })).toEqual({
    slotPath,
    state: 'released',
  });
  expect((await mine(server)).slots.some((s) => s.slotPath === slotPath)).toBe(false);
});

it('keeping a moved shift asks for approval and needs the known wording version', async () => {
  const server = make({ scenarios: ['moved'] });
  const slotPath = `${E}/mv/slots/mine`;
  const stale = { ...confirm, confirmationTextVersion: 'worker-v0' };
  await expect(
    server.call('slots.resolveMove', { slotPath, choice: 'keep', overCap: stale }),
  ).rejects.toMatchObject({ code: 'INVALID_INPUT' });
  const kept = await server.call('slots.resolveMove', {
    slotPath,
    choice: 'keep',
    overCap: confirm,
  });
  expect(kept).toEqual({ slotPath, state: 'requested' });
});

it('refuses to resolve a shift that was not moved', async () => {
  const server = make();
  await expect(
    server.call('slots.resolveMove', { slotPath: `${E}/m1/slots/mine`, choice: 'release' }),
  ).rejects.toMatchObject({ code: 'SLOT_STATE' });
});

const CHECKIN = `${E}/n1/records/mine`;

it('[R-UX-049] accepts a correction request only for a missed check-in, with a fixed reason', async () => {
  const server = make({ scenarios: ['nocheckin'] });
  expect(
    await server.call('attendance.contest', { checkinPath: CHECKIN, reason: 'was_present' }),
  ).toMatchObject({ checkinPath: CHECKIN });
  await expect(
    server.call('attendance.contest', { checkinPath: `${E}/m1/records/mine`, reason: 'other' }),
  ).rejects.toMatchObject({ code: 'NOT_CONTESTABLE' });
});

it('[R-UX-049] refuses a correction request whose reason is not one of the fixed codes', async () => {
  const server = make({ scenarios: ['nocheckin'] });
  for (const reason of ['health', 'accommodation', '', 'was present']) {
    await expect(
      server.call('attendance.contest', { checkinPath: CHECKIN, reason: reason as never }),
    ).rejects.toMatchObject({ code: 'INVALID_INPUT' });
  }
});

it('refuses an over-20 request that carries a wording version it does not know', async () => {
  const server = make();
  const stale = { ...confirm, confirmationTextVersion: 'worker-v0' };
  await expect(
    server.call('slots.claim', { eventPath: `${E}/e2`, overCap: stale }),
  ).rejects.toMatchObject({ code: 'INVALID_INPUT' });
});

it('cancelling a request is never a late drop', async () => {
  const server = make();
  await server.call('slots.claim', { eventPath: `${E}/e2`, overCap: confirm });
  const data = await mine(server);
  const requested = data.slots.find((s) => s.state === 'requested');
  const r = await server.call('slots.drop', { slotPath: requested?.slotPath });
  expect(r).toMatchObject({ late: false });
});

it('registers a device token each time it is sent, and refuses an empty one', async () => {
  const server = make();
  expect(await server.call('devices.register', { token: 't1' })).toEqual({ registered: true });
  await server.call('devices.register', { token: 't1' });
  expect(server.state.devices.size).toBe(1);
  expect(server.state.deviceRegistrations).toBe(2);
  await expect(server.call('devices.register', { token: '' })).rejects.toMatchObject({
    code: 'INVALID_INPUT',
  });
});

it('[R-UX-049] a correction asked for after the time has passed is refused with its own code', () => {
  const state = initialState(Date.now(), { scenarios: ['nocheckin'] });
  const slot = state.mine.find((s) => s.state === 'no_checkin');
  if (slot?.noCheckin === undefined) throw new Error('scenario missing');
  const late = { ...slot, noCheckin: { ...slot.noCheckin, contestBy: new Date(0).toISOString() } };
  state.mine.splice(state.mine.indexOf(slot), 1, late);
  expect(() =>
    contest(state, { checkinPath: slot.noCheckin?.checkinPath ?? '', reason: 'other' }, Date.now()),
  ).toThrowError(expect.objectContaining({ code: 'WINDOW_CLOSED' }));
});
