import { expect, it } from 'vitest';
import { COURSE_TONES, courseTone } from './course';

it('gives a course the same colour slot every time, whatever the spacing or case', () => {
  expect(courseTone('CS 160')).toBe(courseTone('CS 160'));
  expect(courseTone('  cs   160 ')).toBe(courseTone('CS 160'));
});

it('always returns a slot from 1 to 8', () => {
  for (const code of ['CS 160', 'MATH 150', 'STAT 119', 'CS 096', 'X', '']) {
    const tone = courseTone(code);
    expect(tone).toBeGreaterThanOrEqual(1);
    expect(tone).toBeLessThanOrEqual(COURSE_TONES);
  }
});

it('spreads the courses across the slots', () => {
  const tones = new Set(Array.from({ length: 40 }, (_, i) => courseTone(`CS ${100 + i}`)));
  expect(tones.size).toBeGreaterThanOrEqual(6);
});
