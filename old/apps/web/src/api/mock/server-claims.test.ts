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
    .call('slots.claim', { eventPath: `orgs/o1/units/u2/events/e3` })
    .catch((e: ApiError) => e);
  expect(error).toMatchObject({ code: 'SLOT_TAKEN' });
  const similar = (error as ApiError).details.similar ?? [];
  expect(similar.length).toBeGreaterThan(0);
  expect(similar.every((s) => s.eventPath !== `orgs/o1/units/u2/events/e3`)).toBe(true);
  const open = (await server.call('slots.listOpen', {})) as { exams: { eventPath: string }[] };
  expect(open.exams.some((e) => e.eventPath === `orgs/o1/units/u2/events/e3`)).toBe(false);
});

it('refuses an exam that conflicts with a busy time, with the reason', async () => {
  const error = await make()
    .call('slots.claim', { eventPath: `orgs/o1/units/u3/events/e5` })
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
    confirmationTextVersion: 'worker-v1',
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

it('[R-UX-040] P-42: refuses a first claim for a course without the confirmation, then accepts it once', async () => {
  const server = make({ scenarios: ['enrolment'] });
  const eventPath = `${E}/e1`;
  await expect(server.call('slots.claim', { eventPath })).rejects.toMatchObject({
    code: 'NOT_ENROLLED_CONFIRMATION_REQUIRED',
  });
  const first = (await server.call('slots.claim', {
    eventPath,
    notEnrolledConfirmed: true,
  })) as { slotPath: string; state: string };
  expect(first.state).toBe('assigned');
  // The confirmation is kept for that course: a later claim in the same course needs no flag.
  await server.call('slots.drop', { slotPath: first.slotPath });
  expect(await server.call('slots.claim', { eventPath })).toMatchObject({ state: 'assigned' });
});

it("lists the worker's own departments and the exams of each", async () => {
  const open = (await make().call('slots.listOpen', {})) as {
    units: { id: string }[];
    exams: { unit: { id: string } }[];
  };
  expect(open.units.map((u) => u.id)).toEqual(['u1', 'u2', 'u3']);
  expect(new Set(open.exams.map((e) => e.unit.id)).size).toBeGreaterThanOrEqual(2);
});

it("splits this week's hours by department, and the parts add up to the total", async () => {
  const h = (await make().call('hours.mine', {})) as {
    allocatedMinutes: number;
    proctoringMinutes: number;
    units: { allocatedMinutes: number; proctoringMinutes: number }[];
  };
  expect(h.units.reduce((n, u) => n + u.allocatedMinutes, 0)).toBe(h.allocatedMinutes);
  expect(h.units.reduce((n, u) => n + u.proctoringMinutes, 0)).toBe(h.proctoringMinutes);
});
