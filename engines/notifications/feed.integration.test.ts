import { createHash } from 'node:crypto';
import { expect, it } from 'vitest';
import { calendarFeed, rotateFeedToken } from './feed';
import { feedItem, ORG, World } from './testing.ports.fakes';

const ctx = { orgId: ORG, pid: 'pw1', oa: false, units: {} };
let active = true;
const items = [feedItem(0)];
const d = (w: World) => ({
  now: w.now,
  newId: w.newId,
  run: w.run,
  feed: { ownAssignments: () => Promise.resolve({ active, items }) },
  limiter: { allow: () => Promise.resolve(true) },
});

it('[R-NOT-012] a person subscribes, sees own assignments, and sees a new claim at the next fetch', async () => {
  const w = new World();
  const { token } = await w.run((tx) => rotateFeedToken(ctx, tx, w));
  expect((await calendarFeed(token, d(w))).body.match(/BEGIN:VEVENT/g)).toHaveLength(1);
  items.push(feedItem(2));
  const r = await calendarFeed(token, d(w));
  expect(r.body.match(/BEGIN:VEVENT/g)).toHaveLength(2);
  expect(r.headers['Cache-Control']).toBe('no-store');
  items.length = 1;
});

it('[R-NOT-013] [R-NOT-024] only a hash is stored, rotation ends the old link, and removal ends the feed', async () => {
  const w = new World();
  const first = (await w.run((tx) => rotateFeedToken(ctx, tx, w))).token;
  const hash = createHash('sha256').update(first).digest('hex');
  expect(w.store.paths(`orgs/${ORG}/calendarFeeds/`)).toEqual([
    `orgs/${ORG}/calendarFeeds/${hash}`,
  ]);
  const all = JSON.stringify([...w.store.docs.values()]);
  expect(all).not.toContain(first.split('.')[1] as string);
  const second = (await w.run((tx) => rotateFeedToken(ctx, tx, w))).token;
  expect((await calendarFeed(first, d(w))).status).toBe(404);
  expect((await calendarFeed(second, d(w))).status).toBe(200);
  active = false;
  expect((await calendarFeed(second, d(w))).status).toBe(404);
  active = true;
});
