import { expect, it } from 'vitest';
import { reportsMyRecords } from './reports-my-records';
import type { RecordsRuntimes } from './reports-my-records';
import { EVENT_PATH, NOW, iso, makeApi } from './api-world.fakes';

function setup() {
  const w = makeApi();
  const files = new Map<string, string>();
  const rt: RecordsRuntimes = {
    ...w.rt,
    newId: () => 'file1',
    store: {
      put: (name: string, text: string) => Promise.resolve(void files.set(name, text)),
      signedUrl: (name: string, _f: string, at: number) =>
        Promise.resolve(`https://files.test/${name}?exp=${at}`),
      list: () => Promise.resolve({ objects: [], next: undefined }),
      remove: () => Promise.resolve(),
    } satisfies RecordsRuntimes['store'],
  };
  return { w, rt, files };
}

it('[R-CHK-039] reports.myRecords: a declined walk-in shows "Walk-in not approved" with no minutes and the HR line, naming nobody else', async () => {
  const { w, rt, files } = setup();
  w.store.seed('orgs/o1/units/u1/substitutions/e1_s1', {
    eventId: 'e1',
    slotPath: `${EVENT_PATH}/slots/s1`,
    unitId: 'u1',
    absentPersonId: 'w2',
    walkInPersonId: 'w1',
    requestedBy: 'h1',
    idCheckAttested: true,
    status: 'declined',
    requestedAt: iso(NOW),
    expiresAt: iso(NOW + 86_400_000),
    decidedAt: null,
    decidedBy: null,
    reasonCode: null,
    originalAbsent: null,
    updatedAt: iso(NOW),
    updatedBy: 'system',
  });
  await reportsMyRecords('tok', {}, rt);
  const csv = [...files.values()][0] as string;
  expect(csv).toContain('walk_in_not_approved');
  expect(csv).toContain('Walk-in not approved');
  expect(csv).toContain("isn't your timesheet");
  expect(csv).not.toMatch(/w2|h1/);
});

it('[R-CHK-039] reports.myRecords: without a declined walk-in there is no HR line', async () => {
  const { rt, files } = setup();
  await reportsMyRecords('tok', {}, rt);
  expect([...files.values()][0]).not.toContain("isn't your timesheet");
});
