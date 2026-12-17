import { expect, it } from 'vitest';
import { CONFIRMATION_CATEGORY, confirmationCandidate, planPurge } from './index';
import { NOW, ago, plan } from './retention.fakes';

const PATH = 'orgs/o1/people/w1/enrolmentConfirmations/off1__t1';
const mine = (days: number) => [confirmationCandidate(PATH, ago(days), 'w1')];

it('[R-PRV-026] a confirmation is a candidate of its own category that also describes bookings', () => {
  expect(confirmationCandidate(PATH, ago(1), 'w1')).toEqual({
    path: PATH,
    category: CONFIRMATION_CATEGORY,
    createdAt: ago(1),
    categories: ['bookings'],
    subjectIds: ['w1'],
  });
});

it('[R-PRV-010] a confirmation is never purged while its own category, or bookings, has no schedule', () => {
  expect(planPurge({}, NOW, mine(9000), [])).toEqual([]);
  expect(plan({ retentionDays: { enrolmentConfirmation: 30 } }, mine(9000))).toEqual([]);
  expect(plan({ retentionDays: { bookings: 30 } }, mine(9000))).toEqual([]);
});

it('[R-PRV-026] a confirmation lasts as long as the longest of its own period and the bookings period', () => {
  const policy = { retentionDays: { enrolmentConfirmation: 30, bookings: 365 } };
  expect(plan(policy, mine(200))).toEqual([]);
  expect(plan(policy, mine(366))).toEqual(['off1__t1']);
  const longer = { retentionDays: { enrolmentConfirmation: 800, bookings: 365 } };
  expect(plan(longer, mine(366))).toEqual([]);
});

it('[R-PRV-026] a legal hold on the person or on either category keeps a due confirmation', () => {
  const policy = { retentionDays: { enrolmentConfirmation: 30, bookings: 30 } };
  const due = mine(100);
  expect(plan(policy, due)).toEqual(['off1__t1']);
  for (const hold of [
    { holdId: 'h1', subjectId: 'w1' },
    { holdId: 'h2', category: 'enrolmentConfirmation' },
    { holdId: 'h3', category: 'bookings' },
  ])
    expect(plan(policy, due, NOW, [hold])).toEqual([]);
  expect(plan(policy, due, NOW, [{ holdId: 'h4', subjectId: 'w2' }])).toEqual(['off1__t1']);
});

it('[R-PRV-026] a hold narrowed to a unit and the person holds the confirmation too', () => {
  const policy = { retentionDays: { enrolmentConfirmation: 30, bookings: 30 } };
  const hold = { holdId: 'h5', unitId: 'u1', subjectId: 'w1' };
  expect(plan(policy, mine(100), NOW, [hold])).toEqual([]);
});
