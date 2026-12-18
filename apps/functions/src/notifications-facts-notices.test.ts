import { expect, it } from 'vitest';
import { createFactsPort } from './notifications-facts';
import { MemoryFirestore } from './memory-firestore.fakes';
import { EVENT_PATH, ORG, START, seedWorld } from './notifications-world.fakes';

const iso = (ms: number) => new Date(ms).toISOString();
function world() {
  const db = new MemoryFirestore();
  seedWorld(db);
  return { db, facts: createFactsPort(db.asFirestore()) };
}
const removal = (source: string, termId = 'current') => ({
  unitId: 'u1',
  termId,
  endedOn: iso(START),
  source,
});
const released = (payload: unknown) => ({ type: 'person.shiftsReleased', payload });

it('[R-NOT-045] a removal notice whose source event is missing or has no list of shifts fails; it is never "None"', async () => {
  const { db, facts } = world();
  await expect(facts.slots(ORG, 'removal_notice', removal('missing'), 'w1')).rejects.toThrow(
    'removal source event',
  );
  for (const [id, payload] of [
    ['noList', {}],
    ['text', { startsAt: 'soon' }],
    ['nothing', undefined],
  ] as const) {
    db.seed(`orgs/${ORG}/domainEvents/${id}`, released(payload));
    await expect(facts.slots(ORG, 'removal_notice', removal(id), 'w1')).rejects.toThrow(
      'released shifts',
    );
  }
  db.seed(`orgs/${ORG}/domainEvents/empty`, released({ startsAt: [] }));
  expect(await facts.slots(ORG, 'removal_notice', removal('empty'), 'w1')).toMatchObject({
    shifts: 'None',
  });
});

it('[R-NOT-041] with no shift released the event\'s term is used, and "the current term" only when it has none', async () => {
  const { db, facts } = world();
  db.seed(`orgs/${ORG}/terms/t2`, { name: 'Fall 2027' });
  db.seed(`orgs/${ORG}/domainEvents/empty`, released({ startsAt: [] }));
  expect(await facts.slots(ORG, 'removal_notice', removal('empty', 't2'), 'w1')).toMatchObject({
    term: 'Fall 2027',
  });
  expect(await facts.slots(ORG, 'removal_notice', removal('empty', 'current'), 'w1')).toMatchObject(
    {
      term: 'the current term',
    },
  );
});

it('[R-NOT-044] the shift line of a released shift gives course, day and time in the organization time zone', async () => {
  const { facts } = world();
  const slot = `${EVENT_PATH}/slots/s1`;
  expect(await facts.slots(ORG, 'shift_released', { path: slot, item: 'dropped' }, 'w1')).toEqual({
    course: 'CS 160',
    day: 'Wed, Mar 10',
    time: '10:00 AM to 11:00 AM',
  });
  const elsewhere = slot.replace(ORG, 'o9');
  await expect(
    facts.slots(ORG, 'shift_released', { path: elsewhere, item: 'dropped' }, 'w1'),
  ).rejects.toThrow('event');
});

it('[R-NOT-034] formats the removal date in the organization time zone: 10:00 Pacific on Dec 16 is that day, not the day before (L10-11)', async () => {
  const { db, facts } = world();
  db.seed(`orgs/${ORG}/domainEvents/x`, {
    type: 'person.shiftsReleased',
    payload: { startsAt: [] },
  });
  const dec16 = {
    unitId: 'u1',
    termId: 'current',
    endedOn: '2026-12-16T18:00:00.000Z',
    source: 'x',
  };
  expect(await facts.slots(ORG, 'removal_notice', dec16, 'w1')).toMatchObject({
    date: 'Wed, Dec 16',
  });
});

it('[R-CHK-047] a Mark present notice stands only while the record still holds that confirmation', async () => {
  const { db, facts } = world();
  const data = { path: EVENT_PATH, confirmationId: 'c1' };
  const checkin = 'orgs/' + ORG + '/units/u1/checkins/e1_w1';
  const stands = () => facts.stands(ORG, 'checkin_by_host', data, 'w1');
  expect(await stands()).toBe(false);
  db.seed(checkin, { confirmation: { id: 'c1' } });
  expect(await stands()).toBe(true);
  db.seed(checkin, { confirmation: { id: 'c2' } });
  expect(await stands()).toBe(false);
  expect(await facts.stands(ORG, 'checkin_by_host', { path: EVENT_PATH }, 'w1')).toBe(true);
  expect(await facts.stands('orgB', 'checkin_by_host', data, 'w1')).toBe(false);
});

it('[R-CHK-047] a coordinator confirmation (admin_confirm, no confirmation id) stands while the record is present by that method', async () => {
  const { db, facts } = world();
  const data = { path: EVENT_PATH, confirmationId: 'e1' };
  const checkin = 'orgs/' + ORG + '/units/u1/checkins/e1_w1';
  const stands = () => facts.stands(ORG, 'checkin_by_host', data, 'w1');
  expect(await stands()).toBe(false);
  db.seed(checkin, { status: 'present', method: 'admin_confirm' });
  expect(await stands()).toBe(true);
  db.seed(checkin, { status: 'no_check_in', method: 'admin_confirm' });
  expect(await stands()).toBe(false);
  db.seed(checkin, { status: 'present', method: 'code' });
  expect(await stands()).toBe(false);
});

const LEGAL = {
  privacyContact: 'privacy@sdsu.example',
  placeholders: ['your department coordinator'],
};
const rejected = { path: EVENT_PATH };

it('[R-CHK-041] the rejection notice is held while the privacy contact is unset, empty or a placeholder, and is released by a real one', async () => {
  const db = new MemoryFirestore();
  seedWorld(db);
  const held = (legal?: typeof LEGAL) =>
    createFactsPort(db.asFirestore(), legal).held(ORG, 'late_rejected');
  expect(await held()).toBe(true);
  expect(await held({ ...LEGAL, privacyContact: '  ' })).toBe(true);
  expect(await held({ ...LEGAL, privacyContact: 'your department coordinator' })).toBe(true);
  expect(await held(LEGAL)).toBe(false);
  expect(await createFactsPort(db.asFirestore()).held(ORG, 'late_cleared')).toBe(false);
});

it('[R-CHK-041] the rejection notice carries the real privacy contact, and cannot be built without one', async () => {
  const db = new MemoryFirestore();
  seedWorld(db);
  const open = createFactsPort(db.asFirestore());
  await expect(open.slots(ORG, 'late_rejected', rejected, 'w1')).rejects.toThrow('CONFIG_MISSING');
  const set = createFactsPort(db.asFirestore(), LEGAL);
  expect(await set.slots(ORG, 'late_rejected', rejected, 'w1')).toMatchObject({
    privacyContact: 'privacy@sdsu.example',
  });
});

it('[R-EXM-044] the confirm-by date of the walk-in notice is the request expiry, in the organization zone with its abbreviation', async () => {
  const { facts } = world();
  const expiresAt = iso(START + 24 * 3_600_000);
  const slots = await facts.slots(
    ORG,
    'walkin_confirm_needed',
    { path: EVENT_PATH, expiresAt },
    'w1',
  );
  expect(slots['decideBy']).toMatch(/\b(PST|PDT)$/);
  expect(slots['decideBy']).not.toBe('');
  expect(slots['course']).not.toBe('');
});
