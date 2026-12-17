import { expect, it } from 'vitest';
import { render } from '@scheduler/engine-notifications';
import type { OutboxDoc } from '@scheduler/engine-notifications';
import { PROCTORING_COPY } from './copy';

const config = {
  from: 'a@b.test',
  replyTo: 'a@b.test',
  baseUrl: 'https://app.test',
  privacyUrl: 'https://app.test/privacy',
  settingsUrl: 'https://app.test/settings',
  copy: PROCTORING_COPY,
};
const doc = (kind: string) =>
  ({ kind, recipientId: 'p1', data: { unitId: 'u1' } }) as unknown as OutboxDoc;

it('[R-NOT-034] the removal notice reads exactly as Legal worded it (I9-2)', () => {
  const slots = {
    unit: 'Computer Science',
    term: 'Spring 2027',
    date: 'Wed, Mar 10',
    shifts: 'Mar 12, Mar 19',
  };
  const { text, pushBody, subject } = render({ doc: doc('removal_notice'), config, slots });
  expect(text).toContain(
    'Your proctoring access in Computer Science for Spring 2027 ended on Wed, Mar 10. Shifts released: Mar 12, Mar 19. If this is a mistake, contact your coordinator.',
  );
  expect(`${pushBody} ${subject}`).not.toMatch(/proctoring|ended/);
});

it('[R-NOT-034] with no shifts released the sentence says "None" in their place', () => {
  const slots = {
    unit: 'Computer Science',
    term: 'Spring 2027',
    date: 'Wed, Dec 16',
    shifts: 'None',
  };
  const { text } = render({ doc: doc('removal_notice'), config, slots });
  expect(text).toContain(
    'Your proctoring access in Computer Science for Spring 2027 ended on Wed, Dec 16. Shifts released: None. If this is a mistake, contact your coordinator.',
  );
});
