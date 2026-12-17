import { expect, it } from 'vitest';
import { claimAny } from '../claim-any';
import {
  ctxOf,
  errorOf,
  EVENT_PATH,
  makeWorld,
  slotPath,
  trailDocs,
  UNIT_PATH,
} from '../testing.fakes';
import { decideOverCap } from './decide';
import { setOverCapSwitch } from './switch';
import {
  ADMIN,
  APPROVE,
  ask,
  bookingDoc,
  doc,
  movedOver,
  overWorld,
  requestIn,
} from './testing.fakes';

const owner = { uid: 'owner1' };
const FLAGS = 'orgs/o1/flags/current';
const turn = (w: ReturnType<typeof overWorld>, input: unknown) =>
  setOverCapSwitch(owner, 'o1', input, w.runtime);

// the university's switch (R-HRS-055)
it('[R-HRS-055] switching on needs the written instruction reference, and stores it with who and when, audited', async () => {
  const w = overWorld({ enabled: false });
  w.store.seed(FLAGS, { surveysEnabled: true });
  expect((await errorOf(turn(w, { enabled: true }))).code).toBe('INVALID_INPUT');
  expect((await errorOf(turn(w, { enabled: true, instructionRef: 'a b' }))).code).toBe(
    'INVALID_INPUT',
  );
  expect((await errorOf(turn(w, { enabled: 'yes' }))).code).toBe('INVALID_INPUT');
  expect((await errorOf(turn(w, { enabled: true, instructionRef: 'x', extra: 1 }))).code).toBe(
    'INVALID_INPUT',
  );
  expect((await errorOf(setOverCapSwitch({}, 'o1', { enabled: false }, w.runtime))).code).toBe(
    'INVALID_INPUT',
  );
  expect(await turn(w, { enabled: true, instructionRef: 'SDSU-2027-014' })).toEqual({
    enabled: true,
    voided: 0,
    failed: 0,
  });
  expect(doc(w, FLAGS)).toMatchObject({
    surveysEnabled: true,
    overCapRequestsEnabled: true,
    overCapSwitch: { instructionRef: 'SDSU-2027-014', setBy: 'owner1' },
  });
  const entry = trailDocs(w.store).audit.find((a) => a['action'] === 'overcap.switchedOn');
  expect(entry).toMatchObject({
    actorId: 'owner1',
    after: { enabled: true, instructionRef: 'SDSU-2027-014' },
  });
});

it('[R-HRS-055] switching off voids every open request: held slots reopen, kept slots are released, events go out', async () => {
  const w = overWorld({ grades: { w2: 100 } });
  const r = await ask(w);
  w.store.seed('orgs/o1/units/u1', { name: 'CS' });
  w.store.seed(`${UNIT_PATH}/overcapRequests/bad`, { state: 'pending' });
  const out = await turn(w, { enabled: false });
  expect(out).toEqual({ enabled: false, voided: 1, failed: 1 });
  expect(doc(w, r.requestPath)).toMatchObject({ state: 'voided', endReason: 'switch_off' });
  expect(w.store.at(r.slotPath)).toMatchObject({ state: 'open', holdUntil: null });
  expect(w.store.at(`${r.slotPath}/private/requestHold`)).toBeUndefined();
  expect(bookingDoc(w, 'w1')).toMatchObject({ pending: [] });
  const types = trailDocs(w.store).events.map((e) => e['type']);
  expect(types).toEqual(
    expect.arrayContaining(['overcap.voided', 'slot.reopened', 'overcap.switched']),
  );
  expect(doc(w, FLAGS)).toMatchObject({ overCapRequestsEnabled: false });
  expect((await errorOf(claimAny(ctxOf('w1'), EVENT_PATH, w.runtime))).code).toBe('HOUR_CAP_SOFT');
});

it('[R-HRS-055] switching off releases a kept slot of an admin move with hours_limit, never as a drop', async () => {
  const { w } = await movedOver();
  w.store.seed('orgs/o1/units/u1', { name: 'CS' });
  expect(await turn(w, { enabled: false })).toMatchObject({ voided: 1, failed: 0 });
  expect(doc(w, requestIn(w))).toMatchObject({ state: 'voided', endReason: 'switch_off' });
  expect(w.store.at(slotPath(1))).toMatchObject({ state: 'open' });
  expect(w.store.paths(`${UNIT_PATH}/drops/`)).toEqual([]);
});

it('[R-HRS-055] a request cannot be approved while the switch is off', async () => {
  const w = overWorld();
  const r = await ask(w);
  w.store.seed(FLAGS, { overCapRequestsEnabled: false });
  const e = await errorOf(decideOverCap(ADMIN, r.requestPath, APPROVE, 1, w.runtime));
  expect(e).toMatchObject({ code: 'HOUR_CAP_SOFT' });
  expect(doc(w, r.requestPath)).toMatchObject({ state: 'pending' });
});

it('[R-HRS-055] refuses a caller or input that is not an object, and works on an organization with no flags yet', async () => {
  const w = overWorld({ enabled: false });
  expect((await errorOf(setOverCapSwitch(undefined, 'o1', {}, w.runtime))).code).toBe(
    'INVALID_INPUT',
  );
  expect((await errorOf(setOverCapSwitch(owner, 'o1', undefined, w.runtime))).code).toBe(
    'INVALID_INPUT',
  );
  const bare = makeWorld(['w1'], 1);
  expect(
    await setOverCapSwitch(owner, 'o1', { enabled: true, instructionRef: 'r1' }, bare.runtime),
  ).toMatchObject({
    enabled: true,
  });
  expect(doc(bare, FLAGS)).toMatchObject({ overCapRequestsEnabled: true });
});

it('[R-HRS-060] switching off works through many requests, page after page, and skips what it cannot end', async () => {
  const w = overWorld();
  w.store.seed('orgs/o1/units/u1', { name: 'CS' });
  for (let i = 0; i < 101; i += 1)
    w.store.seed(`${UNIT_PATH}/overcapRequests/bad${String(i).padStart(3, '0')}`, {
      state: 'pending',
    });
  expect(await turn(w, { enabled: false })).toEqual({ enabled: false, voided: 0, failed: 101 });
});
