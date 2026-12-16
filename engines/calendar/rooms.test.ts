import { expect, it } from 'vitest';
import { adminUpdateEvent } from './admin';
import { createEvent } from './create';
import { lockDue } from './lock';
import { cancelEvent, updateEvent } from './update';
import {
  OFFERING,
  START,
  admin,
  codeOf,
  host,
  makeWorld,
  otherHost,
  post,
  run,
} from './testing.fakes';
import { DAY } from './testing.fakes';

it('[R-EXM-035] every room must exist in the organization locations when posting', async () => {
  const w = makeWorld();
  const go = (rooms: string[]) =>
    codeOf(run(w, () => createEvent(host, post({ locationIds: rooms }), w.deps)));
  expect(await go(['room1', 'nowhere'])).toBe('INVALID_INPUT');
  expect(await go(['room1', 'roomX'])).toBe('OK');
  expect(
    w.store.paths('orgs/orgA/units/u1/events/').filter((p) => !p.includes('/slots/')),
  ).toHaveLength(1);
});

it('[R-EXM-035] rooms are checked on a host edit and on an admin change', async () => {
  const w = makeWorld();
  const { path } = await run(w, () => createEvent(host, post(), w.deps));
  const edit = (patch: unknown) => codeOf(run(w, () => updateEvent(host, path, patch, 1, w.deps)));
  expect(await edit({ locationIds: ['nowhere'] })).toBe('INVALID_INPUT');
  w.clock = START - 7 * DAY;
  await run(w, () => lockDue(path, w.deps));
  const fix = (r: string) =>
    codeOf(run(w, () => adminUpdateEvent(admin, path, { locationIds: [r] }, 2, w.deps)));
  expect(await fix('nowhere')).toBe('INVALID_INPUT');
  expect(await fix('roomY')).toBe('OK');
});

it('[R-EXM-035] host checks use the offering current hostIds, not the copy on the event', async () => {
  const w = makeWorld();
  const { path } = await run(w, () => createEvent(host, post(), w.deps));
  w.store.seed(OFFERING, { ...w.store.at(OFFERING), hostIds: ['ph9'] });
  expect(await codeOf(run(w, () => updateEvent(host, path, { kind: 'final' }, 1, w.deps)))).toBe(
    'NOT_AUTHORIZED',
  );
  expect(await codeOf(run(w, () => cancelEvent(host, path, 'other', 1, w.deps)))).toBe(
    'NOT_AUTHORIZED',
  );
  const out = await run(w, () => updateEvent(otherHost, path, { kind: 'final' }, 1, w.deps));
  expect(out.event.kind).toBe('final');
});

it('[R-EXM-035] an event whose offering is missing cannot be edited', async () => {
  const w = makeWorld();
  const { path } = await run(w, () => createEvent(host, post(), w.deps));
  w.store.docs.delete(OFFERING);
  expect(await codeOf(run(w, () => updateEvent(host, path, { kind: 'final' }, 1, w.deps)))).toBe(
    'INVALID_INPUT',
  );
});
