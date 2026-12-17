import { expect, it } from 'vitest';
import { claimAny } from '../claim-any';
import { ctxOf, errorOf, EVENT_PATH, slotPath, trailDocs, UNIT_PATH } from '../testing.fakes';
import { setOverCapSwitch } from './switch';
import { ask, doc, movedOver, overWorld, requestIn } from './testing.fakes';

const owner = { uid: 'owner1' };
const turn = (w: ReturnType<typeof overWorld>, input: unknown) =>
  setOverCapSwitch(owner, 'o1', input, w.runtime);

it('[R-HRS-064] switching off releases a kept slot of an admin move with hours_limit, never as a drop', async () => {
  const { w } = await movedOver();
  w.store.seed('orgs/o1/units/u1', { name: 'CS' });
  expect(await turn(w, { enabled: false })).toMatchObject({ voided: 1, failed: 0 });
  expect(doc(w, requestIn(w))).toMatchObject({ state: 'voided', endReason: 'switch_off' });
  expect(w.store.at(slotPath(1))).toMatchObject({ state: 'open' });
  expect(w.store.paths(`${UNIT_PATH}/drops/`)).toEqual([]);
});

it('[R-HRS-064] switching off works through many requests, page after page, and skips what it cannot end', async () => {
  const w = overWorld();
  w.store.seed('orgs/o1/units/u1', { name: 'CS' });
  for (let i = 0; i < 101; i += 1)
    w.store.seed(`${UNIT_PATH}/overcapRequests/bad${String(i).padStart(3, '0')}`, {
      state: 'pending',
    });
  expect(await turn(w, { enabled: false })).toEqual({ enabled: false, voided: 0, failed: 101 });
});

it('[R-HRS-064] the voided event and audit entry carry the reason switch_off, and no name or hours', async () => {
  const w = overWorld();
  const r = await ask(w);
  w.store.seed('orgs/o1/units/u1', { name: 'CS' });
  await turn(w, { enabled: false });
  const ev = trailDocs(w.store).events.find((e) => e['type'] === 'overcap.voided');
  expect(JSON.stringify(ev)).toContain('"reason":"switch_off"');
  expect(JSON.stringify(ev)).not.toMatch(/minutes|hours/i);
  const entry = trailDocs(w.store).audit.find((a) => a['action'] === 'overcap.voided');
  expect(entry).toMatchObject({ reason: 'switch_off', target: r.requestPath });
});

it('[R-HRS-064] switching off twice ends nothing the second time', async () => {
  const w = overWorld();
  await ask(w);
  w.store.seed('orgs/o1/units/u1', { name: 'CS' });
  expect(await turn(w, { enabled: false })).toMatchObject({ voided: 1, failed: 0 });
  expect(await turn(w, { enabled: false })).toMatchObject({ voided: 0, failed: 0 });
});

it("[R-HRS-063] a request the switch ended does not use up the worker's one request for the event", async () => {
  const w = overWorld();
  await ask(w);
  w.store.seed('orgs/o1/units/u1', { name: 'CS' });
  await turn(w, { enabled: false });
  await turn(w, { enabled: true, instructionRef: 'SDSU-2027-015' });
  const again = await errorOf(claimAny(ctxOf('w1'), EVENT_PATH, w.runtime));
  expect(again.code).toBe('NEEDS_HOUR_REASON');
});
