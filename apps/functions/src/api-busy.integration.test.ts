import { expect, it } from 'vitest';
import { busyList } from './api-busy';
import { START, iso, makeApi } from './api-world.fakes';
import type { ApiWorld } from './api-world.fakes';

const failure = async (p: Promise<unknown>) => {
  try {
    await p;
  } catch (e) {
    return e as { code: string; message: string };
  }
  throw new Error('expected failure');
};

const put = (w: ApiWorld, id: string, doc: object) =>
  w.store.seed(`orgs/o1/people/w1/busyBlocks/${id}`, doc);

it('[R-API-014] busy.list: lists only the caller’s own blocks, with ISO weekdays and ISO times', async () => {
  const w = makeApi();
  put(w, 'b1', {
    source: 'self',
    pattern: { kind: 'weekly', isoWeekday: 7, startMinute: 600, endMinute: 660 },
  });
  put(w, 'b2', {
    source: 'self',
    pattern: { kind: 'once', startsAt: START, endsAt: START + 60_000 },
  });
  put(w, 'b3', {
    source: 'roster',
    pattern: { kind: 'weekly', isoWeekday: 1, startMinute: 0, endMinute: 60 },
  });
  w.store.seed('orgs/o1/people/w2/busyBlocks/b9', {
    source: 'self',
    pattern: { kind: 'weekly', isoWeekday: 2, startMinute: 0, endMinute: 60 },
  });
  const out = await busyList('tok', {}, w.rt);
  expect(out.blocks).toEqual([
    { id: 'b1', kind: 'weekly', weekday: 7, startMinute: 600, endMinute: 660 },
    { id: 'b2', kind: 'once', startsAt: iso(START), endsAt: iso(START + 60_000) },
  ]);
});

it('[R-API-014] busy.list: fails closed on a damaged block, and refuses fields', async () => {
  const w = makeApi();
  put(w, 'b1', { source: 'self', pattern: { kind: 'weekly', isoWeekday: 'x' } });
  expect((await failure(busyList('tok', {}, w.rt))).code).toBe('RECORD_INVALID');
  put(w, 'b1', { source: 'self', pattern: { kind: 'sometimes' } });
  expect((await failure(busyList('tok', {}, w.rt))).code).toBe('RECORD_INVALID');
  expect((await failure(busyList('tok', { a: 1 }, w.rt))).message).toBe(
    'The request is not valid.',
  );
});

it('[R-API-014] busy.list: refuses more blocks than the limit', async () => {
  const w = makeApi();
  for (let i = 0; i < 201; i += 1)
    put(w, `b${i}`, {
      source: 'self',
      pattern: { kind: 'weekly', isoWeekday: 1, startMinute: 0, endMinute: 60 },
    });
  expect((await failure(busyList('tok', {}, w.rt))).code).toBe('RECORD_INVALID');
});

it('[R-API-014] busy.list: asks the database for at most 201 documents, never the whole collection', async () => {
  const w = makeApi();
  const asked: { path: string; limit: number }[] = [];
  const first = w.rt.queries.firstDocs;
  const rt = {
    ...w.rt,
    queries: {
      ...w.rt.queries,
      firstDocs: (path: string, limit: number) => {
        asked.push({ path, limit });
        return first(path, limit);
      },
    },
  };
  await busyList('tok', {}, rt);
  expect(asked).toEqual([{ path: 'orgs/o1/people/w1/busyBlocks', limit: 201 }]);
});
