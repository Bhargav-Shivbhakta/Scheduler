import { expect, it } from 'vitest';
import { claimAny } from './claim-any';
import { claimSlot } from './claim';
import { confirmationPathOf, confirmEnrolment, ENROL_TEXT_VERSION } from './enrol-confirm';
import { requestOverCap } from './overcap/create';
import { overWorld, reasonInput } from './overcap/testing.fakes';
import {
  bookingOf,
  ctxOf,
  errorOf,
  EVENT_PATH,
  makeWorld,
  slotPath,
  trailDocs,
} from './testing.fakes';

const [w1, host] = [ctxOf('w1'), ctxOf('h1', 'host')];
const MINE = confirmationPathOf('o1', 'w1', 'off1', 't1');

it('the server enforces the not-enrolled confirmation: [R-API-001] refuses a claim without the worker’s own confirmation', async () => {
  const w = makeWorld(['w1'], 1);
  w.store.docs.delete(MINE);
  const e = await errorOf(claimSlot(w1, slotPath(1), w.runtime));
  expect(e.code).toBe('NOT_ENROLLED_CONFIRMATION_REQUIRED');
  expect(w.store.at(slotPath(1))).toMatchObject({ state: 'open' });
});

it('the server enforces the not-enrolled confirmation: [R-API-001] refuses claimAny the same way, and assigns once the confirmation exists', async () => {
  const w = makeWorld(['w1'], 1);
  w.store.docs.delete(MINE);
  expect((await errorOf(claimAny(w1, EVENT_PATH, w.runtime))).code).toBe(
    'NOT_ENROLLED_CONFIRMATION_REQUIRED',
  );
  await confirmEnrolment(w1, EVENT_PATH, w.runtime);
  expect((await claimAny(w1, EVENT_PATH, w.runtime)).state).toBe('assigned');
});

it('the server enforces the not-enrolled confirmation: [R-API-001] asks an enrolled worker nothing: the imported block comes first', async () => {
  const w = makeWorld(['w1'], 1);
  w.store.docs.delete(MINE);
  w.store.seed(bookingOf('w1'), {
    ...w.store.at<object>(bookingOf('w1')),
    enrolledOfferingIds: ['off1'],
  });
  const e = await errorOf(claimSlot(w1, slotPath(1), w.runtime));
  expect(e).toMatchObject({ code: 'NOT_ELIGIBLE', reason: 'ENROLLED_IN_OFFERING' });
});

it('the server enforces the not-enrolled confirmation: [R-API-001] another person’s confirmation does not count', async () => {
  const w = makeWorld(['w1', 'w2'], 1);
  w.store.docs.delete(MINE);
  const e = await errorOf(claimSlot(w1, slotPath(1), w.runtime));
  expect(e.code).toBe('NOT_ENROLLED_CONFIRMATION_REQUIRED');
});

it('the server enforces the not-enrolled confirmation: [R-API-001] the over-20 request path asks for it too', async () => {
  const w = overWorld({ workers: ['w1'] });
  w.store.docs.delete(MINE);
  const e = await errorOf(requestOverCap(w1, EVENT_PATH, reasonInput, w.runtime));
  expect(e.code).toBe('NOT_ENROLLED_CONFIRMATION_REQUIRED');
});

it('the server enforces the not-enrolled confirmation: [R-API-001] refuses a stored confirmation with a text version the server does not know', async () => {
  const w = makeWorld(['w1'], 1);
  w.store.seed(MINE, { ...w.store.at<object>(MINE), textVersion: 'enrol-v9' });
  expect((await errorOf(claimSlot(w1, slotPath(1), w.runtime))).code).toBe('INVALID_INPUT');
});

it('the server enforces the not-enrolled confirmation: [R-API-001] refuses a stored confirmation for another offering or without a category', async () => {
  const w = makeWorld(['w1'], 1);
  for (const bad of [{ offeringId: 'off2' }, { category: 'x' }, { confirmedAt: 5 }]) {
    w.store.seed(MINE, { ...w.store.at<object>(MINE), ...bad });
    expect((await errorOf(claimSlot(w1, slotPath(1), w.runtime))).code).toBe('RECORD_INVALID');
  }
});

it('confirmEnrolment: [R-API-002] stores the yes in its own transaction, with category and text version, and audits it once', async () => {
  const w = makeWorld(['w1'], 1);
  w.store.docs.delete(MINE);
  const first = await confirmEnrolment(w1, EVENT_PATH, w.runtime);
  expect(first).toEqual({ path: MINE, existing: false });
  expect(w.store.at(MINE)).toMatchObject({
    offeringId: 'off1',
    termId: 't1',
    textVersion: ENROL_TEXT_VERSION,
    category: 'enrolmentConfirmation',
  });
  const again = await confirmEnrolment(w1, EVENT_PATH, w.runtime);
  expect(again.existing).toBe(true);
  const entries = trailDocs(w.store).audit.filter((a) => a['action'] === 'enrolment.confirmed');
  expect(entries).toHaveLength(1);
  expect(entries[0]).toMatchObject({
    actorId: 'w1',
    categories: ['enrolmentConfirmation'],
    subjectIds: ['w1'],
    after: { offeringId: 'off1', termId: 't1' },
  });
});

it('confirmEnrolment: [R-API-002] is kept when the claim then loses the race', async () => {
  const w = makeWorld(['w1', 'w2'], 1);
  w.store.docs.delete(MINE);
  await confirmEnrolment(w1, EVENT_PATH, w.runtime);
  await claimSlot(ctxOf('w2'), slotPath(1), w.runtime);
  expect((await errorOf(claimAny(w1, EVENT_PATH, w.runtime))).code).toBe('SLOT_TAKEN');
  expect(w.store.at(MINE)).toBeDefined();
});

it('confirmEnrolment: [R-API-002] refuses a non-worker, a missing event and a missing offering', async () => {
  const w = makeWorld(['w1'], 1);
  expect((await errorOf(confirmEnrolment(host, EVENT_PATH, w.runtime))).code).toBe(
    'NOT_AUTHORIZED',
  );
  const gone = `${EVENT_PATH.replace('e1', 'e9')}`;
  expect((await errorOf(confirmEnrolment(w1, gone, w.runtime))).code).toBe('INVALID_INPUT');
  w.store.docs.delete('orgs/o1/units/u1/offerings/off1');
  expect((await errorOf(confirmEnrolment(w1, EVENT_PATH, w.runtime))).code).toBe('INVALID_INPUT');
});
