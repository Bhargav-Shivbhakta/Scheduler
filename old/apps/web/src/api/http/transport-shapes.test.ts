import { expect, it } from 'vitest';
import { fetchOf, json, make } from './test-kit';

it('the HTTP adapter: [R-UX-054] maps the screen shapes of busy.add, busy.remove, devices and hold', async () => {
  let body: unknown;
  const answer = (result: unknown) =>
    make(
      fetchOf((_u, init) => {
        body = JSON.parse(String(init.body));
        return json({ result });
      }),
    );
  const once = {
    kind: 'once',
    startsAt: '2027-03-09T17:00:00.000Z',
    endsAt: '2027-03-09T18:00:00.000Z',
  };
  const added = await answer({ id: 'b1', path: 'p', warning: { slotPaths: ['s'] } }).call(
    'busy.add',
    once,
  );
  expect(body).toEqual({
    data: {
      pattern: {
        kind: 'once',
        startsAt: Date.parse(once.startsAt),
        endsAt: Date.parse(once.endsAt),
      },
    },
  });
  expect(added).toEqual({ block: { ...once, id: 'b1' }, overlapsHeldSlot: true });
  const weekly = { kind: 'weekly', weekday: 7, startMinute: 60, endMinute: 120 };
  const w = await answer({ id: 'b2', path: 'p', warning: null }).call('busy.add', weekly);
  expect(body).toEqual({
    data: { pattern: { kind: 'weekly', isoWeekday: 7, startMinute: 60, endMinute: 120 } },
  });
  expect(w).toMatchObject({ overlapsHeldSlot: false });
});

it('[R-UX-054] maps the screen shapes of busy.remove, devices and hold', async () => {
  const answer = (result: unknown) => make(fetchOf(() => json({ result })));
  expect(await answer({ removed: 1 }).call('busy.remove', { id: 'b2' })).toEqual({ id: 'b2' });
  expect(await answer({ devices: 1 }).call('devices.register', { token: 't' })).toEqual({
    registered: true,
  });
  expect(await answer({ devices: 0 }).call('devices.unregister', { token: 't' })).toEqual({
    unregistered: true,
  });
  expect(
    await answer({ slotPath: 's', holdUntil: 'x', existing: false }).call('slots.hold', {
      slotPath: 's',
    }),
  ).toEqual({ holdUntil: 'x' });
});
