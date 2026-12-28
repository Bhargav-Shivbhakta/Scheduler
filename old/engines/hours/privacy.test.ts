import { expect, it } from 'vitest';
import { setAllocation } from './allocation';
import { ledgerView } from './view';
import { readOwnWeek } from './reads';
import { addWork, moveWork, removeWork } from './work';
import { START, UNIT_PATH, WEEK, admin, makeWorld, slotOf, ledgerAt, DAY } from './testing.fakes';

/** Two people with the same membership defaults but very different person records. */
async function twoPeople() {
  const w = makeWorld();
  for (const [pid, extra] of [
    ['alice', { citizenship: 'a', visaStatus: 'F-1', notes: 'x' }],
    ['bob', { citizenship: 'b', visaStatus: 'none', employmentHistory: ['y'] }],
  ] as const) {
    w.store.seed(`orgs/orgA/people/${pid}`, {
      emailLower: `${pid}@t.invalid`,
      status: 'active',
      ...extra,
    });
    w.store.seedMember(`${UNIT_PATH}/memberships/${pid}`, {
      roles: ['worker'],
      active: true,
      defaultGradingMinutesPerWeek: 480,
    });
  }
  return w;
}

it('[R-HRS-036] gives identical results for two people and reads no personal attribute', async () => {
  const w = await twoPeople();
  const person = (pid: string) => `orgs/orgA/people/${pid}`;
  const results = [];
  for (const pid of ['alice', 'bob']) {
    await w.run((tx, deps) => addWork(tx, person(pid), slotOf(1), 'u1', START, 120, deps));
    await w.run((_t, deps) =>
      setAllocation(admin, person(pid), UNIT_PATH, WEEK, 300, 'correction', deps),
    );
    await w.run((tx, deps) => moveWork(tx, person(pid), slotOf(1), START, START + DAY, 150, deps));
    const view = await w.run((tx) => ledgerView(tx, person(pid), WEEK));
    const own = await w.run((_t, deps) =>
      readOwnWeek({ orgId: 'orgA', pid, oa: false, units: {} }, WEEK, deps),
    );
    await w.run((tx, deps) => removeWork(tx, person(pid), slotOf(1), START, deps));
    results.push({ view, own, ledger: w.store.at(ledgerAt(pid)) });
  }
  expect(results[0]).toEqual(results[1]);
  const readPeople = w.store.readPaths.filter((p) => /^orgs\/orgA\/people\/[^/]+$/.test(p));
  expect(readPeople).toEqual([]);
  const allReads = new Set(w.store.readPaths.map((p) => p.replace(/\/(alice|bob)\b/g, '/{p}')));
  for (const path of allReads) {
    expect(path).toMatch(/\/ledgers\/|\/memberships\/|\/policy\/|\/public\/profile$|^orgs\/orgA$/);
  }
});
