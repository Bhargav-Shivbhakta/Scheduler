import { expect, it } from 'vitest';
import { adminCancelEvent, adminUpdateEvent } from './admin';
import { createEvent } from './create';
import { lockDue } from './lock';
import { cancelEvent, updateEvent } from './update';
import { DEFAULT_UNIT_POLICY } from '../rules';
import {
  START,
  UNIT_PATH,
  admin,
  codeOf,
  host,
  isoOf,
  makeWorld,
  post,
  run,
} from './testing.fakes';
import type { World } from './testing.fakes';

const POLICY_PATH = `${UNIT_PATH}/policies/current`;
const MIN = 60_000;
const later = {
  startsAt: isoOf(START + 86_400_000),
  endsAt: isoOf(START + 86_400_000 + 3_600_000),
};
const posted = (w: World) => run(w, () => createEvent(host, post(), w.deps)).then((r) => r.path);
const hostEdit = (w: World, path: string) =>
  codeOf(run(w, () => updateEvent(host, path, later, 1, w.deps)));
const hostCancel = (w: World, path: string) =>
  codeOf(run(w, () => cancelEvent(host, path, 'other', 1, w.deps)));

it('[R-EXM-032] a host cannot change or cancel an event at or after its start', async () => {
  const w = makeWorld();
  const path = await posted(w);
  w.clock = START - 31 * MIN;
  expect(await hostCancel(w, path)).toBe('EVENT_LOCKED');
  const v = makeWorld();
  const p2 = await posted(v);
  v.clock = START;
  expect(await hostEdit(v, p2)).toBe('EVENT_STARTED');
  expect(await hostCancel(v, p2)).toBe('EVENT_STARTED');
});

it('[R-EXM-032] a cancel two hours after the end, and a move of a past event, are refused', async () => {
  const w = makeWorld();
  const path = await posted(w);
  w.clock = START + 75 * MIN + 120 * MIN;
  expect(await hostCancel(w, path)).toBe('EVENT_STARTED');
  expect(await hostEdit(w, path)).toBe('EVENT_STARTED');
  const fresh = { startsAt: isoOf(w.clock + 86_400_000), endsAt: isoOf(w.clock + 90_000_000) };
  expect(await codeOf(run(w, () => updateEvent(host, path, fresh, 1, w.deps)))).toBe(
    'EVENT_STARTED',
  );
});

it('[R-EXM-032] an admin cannot change or cancel a locked event that has started', async () => {
  const w = makeWorld();
  const path = await posted(w);
  w.clock = START - 7 * 86_400_000;
  await run(w, () => lockDue(path, w.deps));
  w.clock = START;
  expect(await codeOf(run(w, () => adminUpdateEvent(admin, path, later, 2, w.deps)))).toBe(
    'EVENT_STARTED',
  );
  expect(await codeOf(run(w, () => adminCancelEvent(admin, path, 'other', 2, w.deps)))).toBe(
    'EVENT_STARTED',
  );
});

it('[R-EXM-032] the 15-minute correction window ends at the start of the event', async () => {
  const w = makeWorld();
  w.store.seed(POLICY_PATH, { ...DEFAULT_UNIT_POLICY, checkInWindow: 0 });
  w.clock = START - 10 * MIN;
  const path = await posted(w);
  w.clock = START - 5 * MIN;
  expect(await hostEdit(w, path)).toBe('OK');
  const v = makeWorld();
  v.store.seed(POLICY_PATH, { ...DEFAULT_UNIT_POLICY, checkInWindow: 0 });
  v.clock = START - 10 * MIN;
  const p2 = await posted(v);
  v.clock = START + MIN;
  expect(await hostEdit(v, p2)).toBe('EVENT_STARTED');
});

it('[R-EXM-037] no host or admin changes or cancels once the check-in window has opened', async () => {
  const w = makeWorld();
  const path = await posted(w);
  w.clock = START - 7 * 86_400_000;
  await run(w, () => lockDue(path, w.deps));
  w.clock = START - 30 * MIN;
  expect(await codeOf(run(w, () => adminUpdateEvent(admin, path, later, 2, w.deps)))).toBe(
    'EVENT_STARTED',
  );
  expect(await codeOf(run(w, () => adminCancelEvent(admin, path, 'other', 2, w.deps)))).toBe(
    'EVENT_STARTED',
  );
  w.clock = START - 31 * MIN;
  expect(await codeOf(run(w, () => adminCancelEvent(admin, path, 'other', 2, w.deps)))).toBe('OK');
});

it('[R-EXM-037] a missing or invalid check-in window refuses the change (fail closed)', async () => {
  for (const bad of [undefined, -1, 1.5, '30']) {
    const w = makeWorld();
    const path = await posted(w);
    w.store.seed(`${UNIT_PATH}/policies/current`, {
      ...DEFAULT_UNIT_POLICY,
      ...(bad === undefined ? {} : { checkInWindow: bad }),
    });
    expect(await hostEdit(w, path)).toBe('INVALID_INPUT');
  }
});
