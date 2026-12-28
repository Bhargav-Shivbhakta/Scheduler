import type { Firestore } from 'firebase-admin/firestore';
import { expect, it } from 'vitest';
import { runReadView } from './read-view';

const member = (path: string, unit: string) => ({
  ref: { path, parent: { parent: { id: unit } } },
  data: () => ({ roles: ['worker'], active: true }),
});

it("lists the person's memberships in every unit, and nothing at a path that is not one", async () => {
  const db = {
    collectionGroup: (name: string) => ({
      where: () => ({
        where: () => ({
          get: () =>
            Promise.resolve({
              docs: [
                member('orgs/o1/units/u1/memberships/p1', 'u1'),
                member('orgs/o1/units/u2/memberships/p1', 'u2'),
                member('orgs/o1/units/u1/memberships/p2', 'u1'),
                member(`orgs/o2/units/u1/${name}/p1`, 'u1'),
              ],
            }),
        }),
      }),
    }),
  } as unknown as Firestore;
  const out = await runReadView(db, async (r) => ({
    found: await r.listMemberships('o1', 'p1'),
    keys: Object.keys(r).sort(),
  }));
  expect(out.found.map((f) => f.unitId)).toEqual(['u1', 'u2']);
  expect(out.found[0]?.data).toEqual({ roles: ['worker'], active: true });
  expect(out.keys).toEqual(['get', 'listAll', 'listMemberships', 'now']);
});
