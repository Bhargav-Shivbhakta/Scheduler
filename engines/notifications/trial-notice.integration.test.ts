import { expect, it } from 'vitest';
import { queue, sendOnce } from './sender.fakes';
import { TRIAL_FOOTER, TRIAL_SUBJECT_PREFIX } from './trial-copy';
import { member, World } from './testing.ports.fakes';

const people = (trial: boolean) => {
  const w = new World();
  w.people.set('pw1', { ...member(), trial });
  return w;
};

it('[R-PRV-034] every email and push a trial org sends starts with [Trial] and ends with the approved footer', async () => {
  const w = people(true);
  await queue(w, 'unfilled_72');
  await sendOnce(w);
  expect(w.emails).toHaveLength(1);
  expect(w.emails[0]?.subject.startsWith('[Trial] ')).toBe(true);
  expect(w.emails[0]?.text.endsWith(TRIAL_FOOTER)).toBe(true);
  expect(w.pushes[0]?.title.startsWith(TRIAL_SUBJECT_PREFIX)).toBe(true);
  expect(TRIAL_FOOTER).toBe('This is a Quarters trial message. Nothing in it is official.');
});

it('[R-PRV-034] a non-trial org notice carries neither the prefix nor the footer', async () => {
  const t = people(true);
  await queue(t, 'unfilled_72');
  await sendOnce(t);
  const plain = people(false);
  await queue(plain, 'unfilled_72');
  await sendOnce(plain);
  expect(plain.emails[0]?.subject).not.toContain('[Trial]');
  expect(plain.emails[0]?.text).not.toContain(TRIAL_FOOTER);
  expect(t.emails[0]?.text).toContain(TRIAL_FOOTER);
});
