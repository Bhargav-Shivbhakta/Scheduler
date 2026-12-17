import { createHash } from 'node:crypto';
import { expect, it } from 'vitest';
import { calendarFeed, redactFeedPath, rotateFeedToken } from './feed';
import { sha256Hex } from './hash';
import { feedItem, ORG, START, World } from './testing.ports.fakes';
import type { FeedPort } from './ports';

const ctx = { orgId: ORG, pid: 'pw1', oa: false, units: {} };
const fixed = (b: number) => () => new Uint8Array(32).fill(b);
let active = true;
const feed: FeedPort = {
  ownAssignments: () => Promise.resolve({ active, items: [feedItem(0), feedItem(5)] }),
};
const deps = (w: World, allow = true) => ({
  now: w.now,
  newId: w.newId,
  run: w.run,
  feed,
  limiter: { allow: () => Promise.resolve(allow) },
});
const rotate = (w: World, b = 1) =>
  w.run((tx) => rotateFeedToken(ctx, tx, { ...w, random: fixed(b) }));

it('[R-NOT-013] [R-NOT-024] stores only the SHA-256 of the token, never the token', async () => {
  const w = new World();
  const { token } = await rotate(w);
  const hash = createHash('sha256').update(token).digest('hex');
  expect(sha256Hex(token)).toBe(hash);
  expect(token).toMatch(/^orgA\.[A-Za-z0-9_-]{43}$/);
  expect(w.store.at(`orgs/${ORG}/calendarFeeds/${hash}`)).toMatchObject({ pid: 'pw1', hash });
  const stored = JSON.stringify([...w.store.docs.values()]);
  expect(stored).not.toContain(token);
  expect(stored).not.toContain(token.split('.')[1] as string);
});

it('[R-NOT-013] rotating the token ends the old URL', async () => {
  const w = new World();
  const first = await rotate(w, 1);
  const second = await rotate(w, 2);
  expect(second.token).not.toBe(first.token);
  expect((await calendarFeed(first.token, deps(w))).status).toBe(404);
  expect((await calendarFeed(second.token, deps(w))).status).toBe(200);
  expect(w.store.paths(`orgs/${ORG}/calendarFeeds/`)).toHaveLength(1);
});

it('[R-NOT-012] [R-NOT-024] serves the own assignments as a calendar, never cached, with no hours or other names', async () => {
  const w = new World();
  const { token } = await rotate(w);
  const r = await calendarFeed(token, deps(w));
  expect(r.status).toBe(200);
  expect(r.headers).toEqual({
    'Cache-Control': 'no-store',
    'Content-Type': 'text/calendar; charset=utf-8',
  });
  expect(r.body.match(/BEGIN:VEVENT/g)).toHaveLength(2);
  expect(r.body).toContain('SUMMARY:CS 160 final');
  expect(r.body).toContain(`DTSTART:20270310T180000Z`);
  expect(r.body).not.toMatch(/ATTENDEE|ORGANIZER|DESCRIPTION|minutes|hours/i);
  expect(START).toBeGreaterThan(0);
});

it('[R-NOT-012] a feed reflects a change at the next request', async () => {
  const w = new World();
  const { token } = await rotate(w);
  const items = [feedItem(0)];
  const d = {
    ...deps(w),
    feed: { ownAssignments: () => Promise.resolve({ active: true, items }) },
  };
  expect((await calendarFeed(token, d)).body.match(/BEGIN:VEVENT/g)).toHaveLength(1);
  items.push(feedItem(3));
  expect((await calendarFeed(token, d)).body.match(/BEGIN:VEVENT/g)).toHaveLength(2);
});

it('[R-NOT-024] answers every bad token with the same empty 404', async () => {
  const w = new World();
  const { token } = await rotate(w);
  const wrongSecret = `${ORG}.${'A'.repeat(43)}`;
  const wrongOrg = `other.${token.split('.')[1]}`;
  for (const bad of [undefined, 5, '', 'abc', `${ORG}.short`, wrongSecret, wrongOrg, `${token}x`]) {
    const r = await calendarFeed(bad, deps(w));
    expect(r).toEqual({ status: 404, headers: { 'Cache-Control': 'no-store' }, body: '' });
  }
});

it('[R-NOT-024] stops the feed when the person holds no role any more', async () => {
  const w = new World();
  const { token } = await rotate(w);
  active = false;
  expect((await calendarFeed(token, deps(w))).status).toBe(404);
  active = true;
});

it('rate-limits a token, keyed by its hash and never the raw token', async () => {
  const w = new World();
  const { token } = await rotate(w);
  const keys: string[] = [];
  const d = {
    ...deps(w),
    limiter: { allow: (k: string) => (keys.push(k), Promise.resolve(false)) },
  };
  const r = await calendarFeed(token, d);
  expect(r).toEqual({ status: 429, headers: { 'Cache-Control': 'no-store' }, body: '' });
  expect(keys).toEqual([sha256Hex(token)]);
});

it('rejects a stored record whose hash does not match', async () => {
  const w = new World();
  const { token } = await rotate(w);
  const path = `orgs/${ORG}/calendarFeeds/${sha256Hex(token)}`;
  w.store.seed(path, { pid: 'pw1', hash: 'f'.repeat(64), createdAt: 'x' });
  expect((await calendarFeed(token, deps(w))).status).toBe(404);
  w.store.seed(path, { pid: 'pw1', hash: 'short', createdAt: 'x' });
  expect((await calendarFeed(token, deps(w))).status).toBe(404);
});

it('[R-NOT-013] audits a rotation without the token and refuses a bad caller', async () => {
  const w = new World();
  const { token } = await rotate(w);
  const audit = w.store.paths(`orgs/${ORG}/audit/`).map((p) => JSON.stringify(w.store.at(p)));
  expect(audit).toHaveLength(1);
  expect(audit[0]).toContain('feed.rotated');
  expect(audit[0]).not.toContain(token);
  const bad = { ...ctx, pid: 'a/b' };
  await expect(w.run((tx) => rotateFeedToken(bad, tx, w))).rejects.toThrow('person');
  await expect(w.run((tx) => rotateFeedToken({ ...ctx, orgId: '' }, tx, w))).rejects.toThrow(
    'organization',
  );
});

it('uses real randomness when none is given', async () => {
  const w = new World();
  const a = await w.run((tx) => rotateFeedToken(ctx, tx, w));
  const b = await w.run((tx) => rotateFeedToken(ctx, tx, w));
  expect(a.token).not.toBe(b.token);
});

it('[R-NOT-024] hides the token from request logs', () => {
  expect(redactFeedPath('/ics/orgA.abcdef')).toBe('/ics/[redacted]');
  expect(redactFeedPath('/ics/')).toBe('/ics/[redacted]');
  expect(redactFeedPath('/healthz')).toBe('/healthz');
});
