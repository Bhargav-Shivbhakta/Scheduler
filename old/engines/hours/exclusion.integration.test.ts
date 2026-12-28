import { expect, it } from 'vitest';
import { excludeWork, includeWork } from './exclusion';
import { addWork, removeWork } from './work';
import { ORG, PERSON, START, WEEK, codeOf, ledgerAt, makeWorld, slotOf } from './testing.fakes';
import type { World } from './testing.fakes';

const add = (w: World, n: number, minutes = 60) =>
  w.run((tx, deps) => addWork(tx, PERSON, slotOf(n), 'u1', START, minutes, deps));
const out = (w: World, n: number) =>
  w.run((tx, deps) => excludeWork(tx, PERSON, slotOf(n), START, deps));
const back = (w: World, n: number) =>
  w.run((tx, deps) => includeWork(tx, PERSON, slotOf(n), START, deps));
const drop = (w: World, n: number) =>
  w.run((tx, deps) => removeWork(tx, PERSON, slotOf(n), START, deps));
type Doc = Record<string, unknown>;
const ledger = (w: World) => w.store.at<Doc>(ledgerAt()) as Doc & { entries: Doc[] };
const events = (w: World) =>
  w.store.paths(`orgs/${ORG}/domainEvents/`).map((p) => w.store.at<Doc>(p));
const audits = (w: World) =>
  w.store
    .paths(`orgs/${ORG}/audit/`)
    .map((p) => w.store.at<Record<string, unknown>>(p)?.['action']);

it('[R-HRS-070] work minutes are the sum of counted entries only', async () => {
  const w = makeWorld();
  await add(w, 1, 60);
  await add(w, 2, 90);
  await out(w, 1);
  expect(ledger(w)['workMinutes']).toBe(90);
  expect(ledger(w)['entries']).toHaveLength(2);
  expect(ledger(w)['entries'][0]).toMatchObject({
    slotPath: slotOf(1),
    minutes: 60,
    excluded: 'no_show',
  });
});

it('[R-HRS-071] exclude and include are idempotent: a repeat changes and writes nothing', async () => {
  const w = makeWorld();
  await add(w, 1);
  expect(await out(w, 1)).toMatchObject({ changed: true });
  const once = JSON.stringify(ledger(w));
  expect(await out(w, 1)).toMatchObject({ changed: false });
  expect(JSON.stringify(ledger(w))).toBe(once);
  expect(await back(w, 1)).toMatchObject({ changed: true, overLimit: false });
  expect(await back(w, 1)).toMatchObject({ changed: false });
  expect(ledger(w)['workMinutes']).toBe(60);
  expect(audits(w).slice(-2)).toEqual(['ledger.workExcluded', 'ledger.workIncluded']);
});

it('[R-HRS-071] a slot with no entry is a no-op in both directions', async () => {
  const w = makeWorld();
  expect(await out(w, 5)).toMatchObject({ changed: false });
  expect(await back(w, 5)).toMatchObject({ changed: false });
});

it('[R-HRS-072] allocations and approval reductions are untouched by either', async () => {
  const w = makeWorld();
  await add(w, 1);
  const before = ledger(w)['allocatedByUnit'];
  await out(w, 1);
  await back(w, 1);
  expect(ledger(w)['allocatedByUnit']).toEqual(before);
});

it('[R-HRS-071] including minutes that put the week over the limit still works, flags it and emits one content-limited event', async () => {
  const w = makeWorld();
  await add(w, 1, 300);
  await add(w, 2, 400);
  await out(w, 1);
  await out(w, 2);
  expect(await back(w, 1)).toMatchObject({ overLimit: false });
  expect(await back(w, 2)).toMatchObject({ changed: true, overLimit: true });
  expect(ledger(w)['workMinutes']).toBe(700);
  expect(ledger(w)['overSoftLimit']).toBe(true);
  const over = events(w).filter((e) => e?.['type'] === 'ledger.overLimitAfterCorrection');
  expect(over).toHaveLength(1);
  expect(over[0]?.['payload']).toEqual({
    personId: 'pw1',
    unitId: 'u1',
    weekKey: WEEK,
    slotPath: slotOf(2),
  });
});

it('[R-HRS-074] the over-limit event holds no other unit, minutes or name', async () => {
  const w = makeWorld();
  await add(w, 1, 700);
  await out(w, 1);
  await back(w, 1);
  const payload = JSON.stringify(
    events(w).find((e) => e?.['type'] === 'ledger.overLimitAfterCorrection')?.['payload'],
  );
  expect(payload).not.toMatch(/u2|minutes|allocat|name/i);
});

it('[R-HRS-070] every order of exclude, include and remove ends in the same ledger', async () => {
  const orders: ((w: World) => Promise<unknown>)[][] = [
    [(w) => out(w, 1), (w) => back(w, 1), (w) => drop(w, 1)],
    [(w) => out(w, 1), (w) => drop(w, 1), (w) => back(w, 1)],
    [(w) => drop(w, 1), (w) => out(w, 1), (w) => back(w, 1)],
  ];
  for (const steps of orders) {
    const w = makeWorld();
    await add(w, 1);
    await add(w, 2, 30);
    for (const s of steps) await s(w);
    expect(ledger(w)['workMinutes'], 'remaining entry only').toBe(30);
    expect(ledger(w)['entries']).toEqual([{ slotPath: slotOf(2), unitId: 'u1', minutes: 30 }]);
  }
});

it('[R-HRS-070] a ledger whose sum does not match its counted entries is refused as a bad record', async () => {
  const w = makeWorld();
  await add(w, 1);
  const bad = { ...ledger(w), workMinutes: 61 };
  w.store.seed(ledgerAt(), bad);
  expect(await codeOf(out(w, 1))).toBe('LEDGER_INVALID');
});

it('[R-HRS-071] a slot of another organization or an unreadable time is refused', async () => {
  const w = makeWorld();
  await add(w, 1);
  const foreign = 'orgs/orgB/units/u1/events/e1/slots/s1';
  expect(await codeOf(w.run((tx, d) => excludeWork(tx, PERSON, foreign, START, d)))).toBe(
    'INVALID_INPUT',
  );
  expect(await codeOf(w.run((tx, d) => includeWork(tx, PERSON, slotOf(1), Number.NaN, d)))).toBe(
    'INVALID_INPUT',
  );
});
