import { expect, it } from 'vitest';
import { E1, E2, T0, world } from './host-kit';

const MIN = 60_000;

it('[R-UX-060] the window opens 15 min before the start and closes 10 min after it', async () => {
  const w = world();
  const { events } = await w.call('events.listHosted', {
    from: new Date(T0 - 1e8).toISOString(),
    to: new Date(T0 + 1e9).toISOString(),
  });
  const e1 = events.find((e) => e.eventPath === E1);
  expect(Date.parse(e1?.checkin.opensAt ?? '')).toBe(T0 - 5 * MIN);
  expect(Date.parse(e1?.checkin.closesAt ?? '')).toBe(T0 + 20 * MIN);
  expect(e1?.state).toBe('checkin_open');
  expect(e1?.canEdit).toBe(false);
});

it('[R-UX-074] extends once: the second call, even from a co-host, gets ALREADY_EXTENDED', async () => {
  const w = world();
  const first = await w.call('attendance.extend', { eventPath: E1 });
  expect(Date.parse(first.closesAt)).toBe(T0 + 30 * MIN);
  expect(first.extended).toBe(true);
  expect(await w.code('attendance.extend', { eventPath: E1 })).toBe('ALREADY_EXTENDED');
  expect(w.server.host.audit.filter((a) => a.action === 'attendance.windowExtended')).toHaveLength(
    1,
  );
});

it('[R-UX-074] refuses an extension before the open, after the close, and past the exam end', async () => {
  const w = world();
  w.at(T0 - 4 * MIN);
  expect(await w.code('attendance.extend', { eventPath: E1 })).toBe('OK');
  const early = world();
  early.at(T0 - 30 * MIN);
  expect(await early.code('attendance.extend', { eventPath: E1 })).toBe('CHECKIN_NOT_OPEN');
  const late = world();
  late.at(T0 + 21 * MIN);
  expect(await late.code('attendance.extend', { eventPath: E1 })).toBe('CHECKIN_CLOSED');
  const short = world();
  const rec = short.server.host.events[0];
  if (rec !== undefined) rec.endsAt = rec.startsAt + 8 * MIN;
  expect(await short.code('attendance.extend', { eventPath: E1 })).toBe('EXTENSION_NOT_POSSIBLE');
});

it('[R-UX-060] the closing instant is exclusive: at the close a code is refused', async () => {
  const w = world();
  w.at(T0 + 20 * MIN - 1);
  expect(await w.code('attendance.code', { eventPath: E1, personId: 'p-ava' })).toBe('OK');
  w.at(T0 + 20 * MIN);
  expect(await w.code('attendance.code', { eventPath: E1, personId: 'p-ava' })).toBe(
    'CHECKIN_CLOSED',
  );
});

it('[R-UX-062] a code is refused before the window opens, and a host never gets their own', async () => {
  const w = world();
  w.at(T0 - 30 * MIN);
  expect(await w.code('attendance.code', { eventPath: E1, personId: 'p-ava' })).toBe(
    'CHECKIN_NOT_OPEN',
  );
  w.at(T0);
  expect(await w.code('attendance.code', { eventPath: E1, personId: 'p-host1' })).toBe(
    'NOT_AUTHORIZED',
  );
  expect(await w.code('attendance.code', { eventPath: E1, personId: 'p-dev' })).toBe(
    'NOT_AUTHORIZED',
  );
});

it('[R-UX-062] two devices get the same code, which changes each minute; 30 calls a minute at most', async () => {
  const w = world();
  const a = await w.call('attendance.code', { eventPath: E1, personId: 'p-ava' });
  const b = await w.call('attendance.code', { eventPath: E1, personId: 'p-ava' });
  expect(a).toEqual(b);
  expect(a.code).toMatch(/^\d{6}$/);
  expect(a.qr).toBe(`checkin:v1:h1:${a.code}`);
  expect(Date.parse(a.validUntil) % MIN).toBe(0);
  w.at(T0 + MIN);
  expect((await w.call('attendance.code', { eventPath: E1, personId: 'p-ava' })).code).not.toBe(
    a.code,
  );
  const busy = world();
  for (let i = 0; i < 30; i += 1)
    await busy.call('attendance.code', { eventPath: E1, personId: 'p-ava' });
  expect(await busy.code('attendance.code', { eventPath: E1, personId: 'p-ava' })).toBe(
    'RATE_LIMITED',
  );
});

it('[R-UX-073] the host view writes one disclosure; repeat polls in 15 minutes add a view', async () => {
  const w = world();
  await w.call('attendance.hostView', { eventPath: E1 });
  w.at(T0 + 14 * MIN);
  await w.call('attendance.hostView', { eventPath: E1 });
  const [d, ...rest] = w.server.host.disclosures;
  expect(rest).toHaveLength(0);
  expect(d).toMatchObject({
    recipientKind: 'school_official',
    basis: 'legitimate_educational_interest',
    purpose: 'exam_supervision',
    views: 2,
  });
  expect(d?.subjectIds).toEqual(['p-ava', 'p-ben', 'p-cam']);
  w.at(T0 + 40 * MIN);
  await w.call('attendance.hostView', { eventPath: E1 });
  expect(w.server.host.disclosures).toHaveLength(2);
});

it('[R-UX-070] a trial organization discloses as a trial participant on the trial basis', async () => {
  const w = world({ trial: true });
  await w.call('attendance.hostView', { eventPath: E1 });
  expect(w.server.host.disclosures[0]).toMatchObject({
    recipientKind: 'trial_participant',
    basis: 'trial_consent',
  });
});

it('[R-UX-067] an ISA-only account is refused every host callable; another exam is refused like a missing one', async () => {
  const isa = world({ roles: ['worker'] });
  expect(await isa.code('attendance.hostView', { eventPath: E1 })).toBe('NOT_AUTHORIZED');
  expect(
    await isa.code('events.listHosted', {
      from: new Date(T0).toISOString(),
      to: new Date(T0 + 1e9).toISOString(),
    }),
  ).toBe('NOT_AUTHORIZED');
  const host = world();
  expect(await host.code('attendance.hostView', { eventPath: 'orgs/o1/units/u1/events/zzz' })).toBe(
    'NOT_AUTHORIZED',
  );
  expect(host.server.host.audit.some((a) => a.action === 'attendance.hostViewRefused')).toBe(true);
});

it('[R-UX-068] the host view never carries hours, hold state, ratings or contest details', async () => {
  const w = world();
  const view = await w.call('attendance.hostView', { eventPath: E1 });
  const keys = new Set(view.assignees.flatMap((a) => Object.keys(a)));
  expect(
    [...keys].every((k) =>
      [
        'personId',
        'displayName',
        'status',
        'at',
        'afterStart',
        'checkinPath',
        'confirmedAt',
      ].includes(k),
    ),
  ).toBe(true);
  expect(Object.keys(view).sort()).toEqual(['assignees', 'cancelled', 'window']);
  expect(await w.code('slots.hostSlots', { eventPath: E2 })).toBe('OK');
  expect(await w.call('slots.hostSlots', { eventPath: E1 })).toEqual({
    open: 0,
    assigned: 3,
    checked_in: 0,
  });
});
