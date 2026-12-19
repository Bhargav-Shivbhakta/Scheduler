import { expect, it } from 'vitest';
import {
  advance,
  received,
  refused,
  retryNow,
  GRACE_MS,
  SAFETY_MS,
  shownUntil,
  spoken,
  START,
  viewOf,
  type Code,
  type CodeState,
} from './code-machine';

const ON = { online: true, visible: true };
const code = (value: string, validUntil: number): Code => ({
  value,
  qr: `checkin:v1:h1:${value}`,
  validUntil,
});

/** Runs the machine on a fake server clock; `serve` answers each fetch. */
function run(
  state: CodeState,
  from: number,
  to: number,
  serve: (now: number) => Code | undefined,
  ctx = ON,
) {
  let s = state;
  const fetched: number[] = [];
  for (let t = from; t <= to; t += 500) {
    const step = advance(s, t, ctx);
    s = step.state;
    if (step.fetch) {
      fetched.push(t);
      const c = serve(t);
      s = c === undefined ? refused(s) : received(s, c, t);
    }
  }
  return { s, fetched };
}

it('[R-UX-061] fetches at once, again 3 s before the end, and gets the new code the moment the old one ends', () => {
  // The server answers with the code that is current when it is asked (like attendance.code).
  const serve = (t: number) =>
    code(`c${Math.floor(t / 60_000)}`, (Math.floor(t / 60_000) + 1) * 60_000);
  const a = run(START, 0, 56_500, serve);
  expect(a.fetched).toEqual([0]);
  const b = run(a.s, 57_000, 59_500, serve);
  expect(b.fetched).toEqual([57_000]);
  expect(viewOf(b.s, 59_500, true)).toMatchObject({
    kind: 'code',
    code: { value: 'c0' },
    changing: false,
  });
  const c = run(b.s, 60_000, 60_500, serve);
  expect(c.fetched).toEqual([60_000]);
  expect(viewOf(c.s, 60_500, true)).toMatchObject({
    kind: 'code',
    code: { value: 'c1' },
    changing: false,
  });
});

it('[R-UX-061] shows "changing" until validUntil + 10 s − 2 s, then blanks the code: never a dead code', () => {
  const s: CodeState = { current: code('111111', 60_000), busy: false, lastTryAt: 0 };
  const down = (t: number) => (t > 0 ? undefined : undefined);
  const r = run(s, 57_000, 67_500, down);
  expect(viewOf(r.s, 60_000, true)).toMatchObject({ kind: 'code', changing: true });
  expect(viewOf(r.s, 67_999, true)).toMatchObject({ kind: 'code', changing: true });
  expect(viewOf(r.s, 68_000, true)).toEqual({ kind: 'expired' });
  const after = advance(r.s, 68_000, ON).state;
  expect(after.current).toBeUndefined();
});

it('[R-UX-061] retries every 5 s while online after a refused refresh, and not while offline', () => {
  const down = () => undefined;
  const r = run({ busy: false }, 0, 20_000, down);
  expect(r.fetched).toEqual([0, 5_000, 10_000, 15_000, 20_000]);
  const off = run({ busy: false }, 0, 20_000, down, { online: false, visible: true });
  expect(off.fetched).toEqual([]);
});

it('[R-UX-061] hidden or asleep: nothing is fetched and the code is dropped; on return it fetches at once', () => {
  const s: CodeState = { current: code('222222', 60_000), busy: false };
  const hidden = advance(s, 10_000, { online: true, visible: false });
  expect(hidden).toEqual({ state: { busy: false }, fetch: false });
  const back = advance(hidden.state, 300_000, ON);
  expect(back.fetch).toBe(true);
  expect(viewOf(back.state, 300_000, true)).toEqual({ kind: 'refreshing' });
});

it('[R-UX-061] a Refresh tap forgets the last try so the next tick fetches', () => {
  const s: CodeState = { busy: false, lastTryAt: 1_000 };
  expect(advance(s, 2_000, ON).fetch).toBe(false);
  expect(advance(retryNow(s), 2_000, ON).fetch).toBe(true);
});

it('[R-UX-061] a clock 5 minutes off is handled by the caller: the machine only reads the time it is given', () => {
  const server = 1_000_000;
  const skewed = server + 5 * 60_000;
  const s = received(START, code('333333', server + 40_000), server);
  expect(viewOf(s, server, true)).toMatchObject({ kind: 'code', seconds: 40 });
  expect(viewOf(s, skewed, true)).toEqual({ kind: 'expired' });
});

it('[R-UX-062] the PIN is read digit by digit in two groups', () => {
  expect(spoken('482913')).toBe('4 8 2, 9 1 3');
});

it('[R-UX-061] a code that arrives while another is good becomes the next one; the countdown never goes below 0', () => {
  const s = received(received(START, code('444444', 60_000), 0), code('555555', 120_000), 50_000);
  expect(s.next?.value).toBe('555555');
  expect(viewOf(s, 59_999, true)).toMatchObject({ kind: 'code', seconds: 1 });
});

it('[R-UX-061] the code is blanked 2 s before the server stops accepting it (validUntil + grace − 2 s)', () => {
  const c = code('666666', 60_000);
  expect(shownUntil(c)).toBe(60_000 + GRACE_MS - SAFETY_MS);
  const s = received(START, c, 0);
  expect(viewOf(s, shownUntil(c) - 1, true).kind).toBe('code');
  expect(viewOf(s, shownUntil(c), true).kind).toBe('expired');
  // A device clock up to 2 s slow still never shows a code the server has stopped accepting.
  const serverStops = c.validUntil + GRACE_MS;
  const slowBy2s = serverStops - 2_000;
  expect(viewOf(s, slowBy2s, true).kind).toBe('expired');
});
