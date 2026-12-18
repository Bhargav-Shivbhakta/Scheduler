import { expect, it } from 'vitest';
import { readEventCheckins, unwrapRead } from './admin-reads';
import { contest } from './contest';
import { amendWalkIn } from './walk-in-amend';
import {
  EVENT_PATH,
  MIN,
  UNIT_PATH,
  auditDocs,
  checkinOf,
  codeOf,
  ctxOf,
  ctxRoles,
  eventDocs,
  ledgerOf,
} from './testing.fakes';
import { SUB, decide, request, world } from './testing.walkin.fakes';

const DAY = 24 * 60 * MIN;
const admin = ctxOf('a1', 'unit_admin');
const amend = (w: ReturnType<typeof world>, reason: unknown = 'original_present', who = admin) =>
  amendWalkIn(who, SUB, reason, w.deps);
const approved = async (absent: boolean) => {
  const w = world();
  await request(w);
  await decide(w, 'approve', absent);
  return w;
};

it('[R-CHK-049] the coordinator reverses "absent": the original is covered, not missing, and is told', async () => {
  const w = await approved(true);
  expect(w.store.at(checkinOf('w1'))).toMatchObject({ status: 'no_check_in', substitutedBy: true });
  await amend(w);
  const record = w.store.at(checkinOf('w1')) as Record<string, unknown>;
  expect(record).toMatchObject({ status: 'substituted' });
  expect(record).not.toHaveProperty('substitutedBy');
  expect(w.store.at(SUB)).toMatchObject({
    originalAbsent: false,
    amendReason: 'original_present',
    amendedBy: 'a1',
  });
  expect(w.store.at(ledgerOf('w1'))).toMatchObject({ workMinutes: 0 });
  expect(w.store.at(ledgerOf('w3'))).toMatchObject({ workMinutes: 60 });
  expect(eventDocs(w.store).at(-1)).toMatchObject({
    type: 'attendance.walkInAmended',
    payload: { personId: 'w1' },
  });
  expect(auditDocs(w.store).at(-1)).toMatchObject({
    action: 'attendance.walkInAmended',
    actorId: 'a1',
  });
});

it('[R-CHK-049] it happens once, with a fixed reason, and only for an "absent" outcome', async () => {
  const w = await approved(true);
  expect(await codeOf(amend(w, 'because'))).toBe('INVALID_INPUT');
  await amend(w, 'recorded_in_error');
  expect(await codeOf(amend(w))).toBe('ALREADY_DECIDED');
  const covered = await approved(false);
  expect(await codeOf(amend(covered))).toBe('NOT_CONTESTABLE');
  const pending = world();
  await request(pending);
  expect(await codeOf(amend(pending))).toBe('NOT_CONTESTABLE');
});

it('[R-CHK-049] it is open for 21 days after the decision and not after', async () => {
  const w = await approved(true);
  w.clock += 21 * DAY - 1;
  expect(await codeOf(amend(w))).toBe('OK');
  const v = await approved(true);
  v.clock += 21 * DAY;
  expect(await codeOf(amend(v))).toBe('WINDOW_CLOSED');
});

it('[R-CHK-049] a host, the original, the walk-in and a stranger cannot do it', async () => {
  const w = await approved(true);
  for (const who of [
    ctxOf('h1', 'host'),
    ctxRoles('h1', ['host', 'unit_admin']),
    ctxRoles('w1', ['worker', 'unit_admin']),
    ctxRoles('w3', ['worker', 'unit_admin']),
    ctxOf('x', 'worker'),
    ctxOf('a1', 'unit_admin', 'o2'),
  ])
    expect(await codeOf(amend(w, 'original_present', who))).toBe('NOT_AUTHORIZED');
  expect(await codeOf(amendWalkIn(admin, `${UNIT_PATH}/substitutions/none`, 'other', w.deps))).toBe(
    'NOT_CONTESTABLE',
  );
  expect(await codeOf(amendWalkIn(admin, 'bad path', 'other', w.deps))).toBe('INVALID_INPUT');
});

it('[R-CHK-049] a request for a correction on a covered original stays refused: the coordinator decides', async () => {
  const w = await approved(true);
  const ask = contest(ctxOf('w1'), checkinOf('w1'), 'was_present', w);
  expect(await codeOf(ask)).toBe('NOT_CONTESTABLE');
});

it('[R-CHK-049] an original whose record is not the "covered, absent" one is a bad record, and nothing changes', async () => {
  const w = await approved(true);
  w.store.seed(checkinOf('w1'), { ...w.store.at(checkinOf('w1')), status: 'not_run' });
  expect(await codeOf(amend(w))).toBe('RECORD_INVALID');
  expect(w.store.at(SUB)).toMatchObject({ originalAbsent: true });
});

it('[R-CHK-018] the admin read of an event flags a person an approved walk-in covered, so no request is offered', async () => {
  const w = await approved(true);
  const rows = await w.runtime.transact((s) => readEventCheckins(admin, EVENT_PATH, s));
  const list = unwrapRead(rows);
  expect(list.find((r) => r.personId === 'w1')).toMatchObject({ substitutedBy: true });
  expect(list.find((r) => r.personId === 'w3')).not.toHaveProperty('substitutedBy');
});
