import { expect, it } from 'vitest';
import type { ApiError } from '../errors';
import { createMockServer } from './server';
import { E, make, NOW } from './test-kit';

it('assigns a spot, and a second claim returns the same assignment', async () => {
  const server = make();
  const first = await server.call('slots.claim', { eventPath: `${E}/e1` });
  expect(first).toMatchObject({ state: 'assigned', existing: false });
  const again = await server.call('slots.claim', { eventPath: `${E}/e1` });
  expect(again).toMatchObject({ state: 'assigned', existing: true });
  const open = (await server.call('slots.listOpen', {})) as {
    exams: { eventPath: string; spotsLeft: number }[];
  };
  expect(open.exams.find((e) => e.eventPath === `${E}/e1`)?.spotsLeft).toBe(1);
});

it('answers SLOT_TAKEN with similar exams when the spot went first to someone else', async () => {
  const server = make();
  const error = await server
    .call('slots.claim', { eventPath: `${E}/e3` })
    .catch((e: ApiError) => e);
  expect(error).toMatchObject({ code: 'SLOT_TAKEN' });
  const similar = (error as ApiError).details.similar ?? [];
  expect(similar.length).toBeGreaterThan(0);
  expect(similar.every((s) => s.eventPath !== `${E}/e3`)).toBe(true);
  const open = (await server.call('slots.listOpen', {})) as { exams: { eventPath: string }[] };
  expect(open.exams.some((e) => e.eventPath === `${E}/e3`)).toBe(false);
});

it('refuses an exam that conflicts with a busy time, with the reason', async () => {
  const error = await make()
    .call('slots.claim', { eventPath: `${E}/e5` })
    .catch((e: ApiError) => e);
  expect(error).toMatchObject({ code: 'NOT_ELIGIBLE', details: { reason: 'TIME_CONFLICT' } });
});

it('refuses an unknown exam and an exam that has started', async () => {
  const server = make();
  await expect(server.call('slots.claim', { eventPath: 'nope' })).rejects.toMatchObject({
    code: 'INVALID_INPUT',
  });
  let later = NOW;
  const late = createMockServer({ now: () => later });
  later += 200 * 3_600_000;
  await expect(late.call('slots.claim', { eventPath: `${E}/e1` })).rejects.toMatchObject({
    code: 'EVENT_STARTED',
  });
});

it("asks for approval with the worker's own numbers, then holds the spot with an expiry", async () => {
  const server = make();
  const first = await server
    .call('slots.claim', { eventPath: `${E}/e2` })
    .catch((e: ApiError) => e);
  const numbers = (first as ApiError).details.overCap;
  expect(first).toMatchObject({ code: 'NEEDS_HOUR_REASON' });
  expect(numbers).toMatchObject({
    allocatedMinutes: 840,
    proctoringMinutes: 360,
    thisShiftMinutes: 120,
  });
  const confirm = {
    reasonCode: 'other',
    otherCampusJob: 'no',
    confirmedMaxGradingMinutes: 720,
  } as const;
  const sent = (await server.call('slots.claim', { eventPath: `${E}/e2`, overCap: confirm })) as {
    state: string;
    expiresAt: string;
  };
  expect(sent.state).toBe('requested');
  expect(Date.parse(sent.expiresAt)).toBe(
    Math.min(NOW + 24 * 3_600_000, Date.parse(numbers?.expiresAt ?? '')),
  );
  const tooMuch = { ...confirm, confirmedMaxGradingMinutes: 900 };
  const server2 = make();
  await expect(
    server2.call('slots.claim', { eventPath: `${E}/e2`, overCap: tooMuch }),
  ).rejects.toMatchObject({
    code: 'INVALID_INPUT',
  });
});
