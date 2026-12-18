import { expect, it } from 'vitest';
import { checkinOf, codeOf, eventDocs, ledgerOf, slotPath } from './testing.fakes';
import { CONFIRMATION, SUB, decide, request, types, world } from './testing.walkin.fakes';

const forget = (w: ReturnType<typeof world>) => w.store.seed(CONFIRMATION, undefined as never);
const asked = (w: ReturnType<typeof world>) =>
  eventDocs(w.store).filter((e) => e['type'] === 'attendance.walkInNeedsConfirmation');

it('[R-EXM-044] the host can record a walk-in who has not confirmed yet, and the walk-in is asked to', async () => {
  const w = world();
  forget(w);
  await request(w);
  expect(w.store.at(SUB)).toMatchObject({ status: 'pending' });
  expect(asked(w)).toHaveLength(1);
  expect(asked(w)[0]).toMatchObject({ payload: { personId: 'w3' } });
  expect(w.store.at(ledgerOf('w3'))).toMatchObject({ workMinutes: 0 });
});

it('[R-EXM-044] approval is refused until the walk-in has the yes on file; nothing moves, and the walk-in is asked again', async () => {
  const w = world();
  forget(w);
  await request(w);
  expect(await codeOf(decide(w, 'approve', true))).toBe('ENROLMENT_CONFIRMATION_REQUIRED');
  expect(w.store.at(SUB)).toMatchObject({ status: 'pending' });
  expect(w.store.at(slotPath(1))?.['state']).toBe('unconfirmed');
  expect(w.store.at(ledgerOf('w3'))).toMatchObject({ workMinutes: 0 });
  expect(w.store.at(ledgerOf('w1'))).toMatchObject({ workMinutes: 60 });
  expect(w.store.at(checkinOf('w3'))).toBeUndefined();
  expect(types(w)).not.toContain('attendance.walkInDecided');
  expect(asked(w)).toHaveLength(2);
});

it('[R-EXM-044] once the walk-in has confirmed, the same approval credits the hours', async () => {
  const w = world();
  forget(w);
  await request(w);
  expect(await codeOf(decide(w, 'approve', true))).toBe('ENROLMENT_CONFIRMATION_REQUIRED');
  w.store.seed(CONFIRMATION, {
    offeringId: 'off1',
    termId: 't1',
    confirmedAt: new Date(w.clock - 60_000).toISOString(),
    textVersion: 'enrol-v1',
    category: 'enrolmentConfirmation',
  });
  await decide(w, 'approve', true);
  expect(w.store.at(ledgerOf('w3'))).toMatchObject({ workMinutes: 60 });
  expect(w.store.at(SUB)).toMatchObject({ status: 'approved' });
});

it('[R-EXM-044] a walk-in who already confirmed is not asked, and a decline needs no confirmation', async () => {
  const w = world();
  await request(w);
  expect(asked(w)).toHaveLength(0);
  const x = world();
  forget(x);
  await request(x);
  await decide(x, 'decline', false);
  expect(x.store.at(SUB)).toMatchObject({ status: 'declined' });
});

it('[R-EXM-044] a stored confirmation that cannot be read is refused, not guessed, and nothing is recorded', async () => {
  const w = world();
  w.store.seed(CONFIRMATION, { broken: true });
  expect(await codeOf(request(w))).toBe('RECORD_INVALID');
  expect(w.store.at(SUB)).toBeUndefined();
});
