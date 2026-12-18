import { expect, it } from 'vitest';
import { createMockServer } from './server';
import { E, make, NOW } from './test-kit';

it('flags a drop inside 24 hours as late and a drop outside as not late', async () => {
  const server = make();
  expect(await server.call('slots.drop', { slotPath: `${E}/m2/slots/mine` })).toMatchObject({
    late: true,
  });
  expect(await server.call('slots.drop', { slotPath: `${E}/m1/slots/mine` })).toMatchObject({
    late: false,
  });
  expect(await server.call('slots.drop', { slotPath: `${E}/m1/slots/mine` })).toMatchObject({
    late: false,
  });
  const mine = (await server.call('slots.listMine', {})) as { slots: unknown[] };
  expect(mine.slots).toHaveLength(1);
});

it('refuses a drop once the exam has started', async () => {
  let t = NOW;
  const server = createMockServer({ now: () => t });
  t += 3 * 3_600_000;
  await expect(server.call('slots.drop', { slotPath: `${E}/m3/slots/mine` })).rejects.toMatchObject(
    {
      code: 'EVENT_STARTED',
    },
  );
});

it('holds only with a pending survey and the survey switch on', async () => {
  await expect(make().call('slots.hold', { slotPath: `${E}/e1/slots/s1` })).rejects.toMatchObject({
    code: 'HOLD_NOT_ALLOWED',
    details: { reason: 'NO_PENDING_SURVEY' },
  });
  const on = make({ surveys: true });
  const held = (await on.call('slots.hold', { slotPath: `${E}/e1/slots/s1` })) as {
    holdUntil: string;
  };
  expect(Date.parse(held.holdUntil)).toBe(NOW + 120_000);
  await expect(on.call('slots.hold', { slotPath: 'x' })).rejects.toMatchObject({
    code: 'INVALID_INPUT',
  });
  await expect(on.call('slots.hold', { slotPath: `${E}/e4/slots/s1` })).rejects.toMatchObject({
    details: { reason: 'OUTSIDE_WINDOW' },
  });
});

it('keeps times only: any extra field such as a reason is refused', async () => {
  const server = make();
  const times = {
    kind: 'once',
    startsAt: '2026-12-17T17:00:00Z',
    endsAt: '2026-12-17T18:00:00Z',
  };
  await expect(server.call('busy.add', { ...times, reason: 'doctor' })).rejects.toMatchObject({
    code: 'INVALID_INPUT',
  });
  await expect(server.call('busy.add', { ...times, note: 'x' })).rejects.toMatchObject({
    code: 'INVALID_INPUT',
  });
  expect(await server.call('busy.add', times)).toMatchObject({ overlapsHeldSlot: false });
});

it('checks block limits: end after start, ends in the future, at most 14 days, valid weekly', async () => {
  const server = make();
  const bad = [
    { kind: 'once', startsAt: '2026-12-17T18:00:00Z', endsAt: '2026-12-17T17:00:00Z' },
    { kind: 'once', startsAt: '2026-12-15T17:00:00Z', endsAt: '2026-12-15T18:00:00Z' },
    { kind: 'once', startsAt: '2026-12-17T17:00:00Z', endsAt: '2026-12-31T17:00:01Z' },
    { kind: 'once', startsAt: 'nope', endsAt: 'nope' },
    { kind: 'weekly', weekday: 8, startMinute: 0, endMinute: 60 },
    { kind: 'weekly', weekday: 0, startMinute: 0, endMinute: 60 },
    { kind: 'weekly', weekday: 1, startMinute: 60, endMinute: 60 },
    { kind: 'weekly', weekday: 1, startMinute: 0, endMinute: 1441 },
  ];
  for (const input of bad)
    await expect(server.call('busy.add', input)).rejects.toMatchObject({ code: 'INVALID_INPUT' });
  const edge = { kind: 'once', startsAt: '2026-12-17T17:00:00Z', endsAt: '2026-12-31T17:00:00Z' };
  await expect(server.call('busy.add', edge)).resolves.toBeDefined();
  await expect(
    server.call('busy.add', { kind: 'weekly', weekday: 1, startMinute: 540, endMinute: 600 }),
  ).resolves.toBeDefined();
});

it('warns when a busy time overlaps a slot the worker holds, and removes blocks', async () => {
  const server = make();
  const overlap = {
    kind: 'once',
    startsAt: '2026-12-16T18:10:00Z',
    endsAt: '2026-12-16T18:40:00Z',
  };
  const r = (await server.call('busy.add', overlap)) as {
    block: { id: string };
    overlapsHeldSlot: boolean;
  };
  expect(r.overlapsHeldSlot).toBe(true);
  await server.call('busy.remove', { id: r.block.id });
  expect(await server.call('busy.list', {})).toEqual({ blocks: [] });
});
