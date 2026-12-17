import { expect, it } from 'vitest';
import type { OpenExam, Unit } from '../api/types';
import { ALL, applyFilter, clearFilter, coursesIn, effectiveFilter, readFilter } from './filter';

const cs: Unit = { id: 'u1', name: 'Computer Science' };
const math: Unit = { id: 'u2', name: 'Mathematics' };
const exam = (unit: Unit, courseCode: string): OpenExam =>
  ({ unit, courseCode, eventPath: `${unit.id}/${courseCode}` }) as unknown as OpenExam;
const exams = [exam(cs, 'CS 160'), exam(cs, 'CS 150'), exam(math, 'MATH 150'), exam(cs, 'CS 160')];

it('[R-UX-041] P-43: filters by department, then by class inside it', () => {
  expect(applyFilter(exams, { unit: ALL, course: ALL })).toHaveLength(4);
  expect(applyFilter(exams, { unit: 'u1', course: ALL })).toHaveLength(3);
  expect(applyFilter(exams, { unit: 'u1', course: 'CS 160' })).toHaveLength(2);
  expect(applyFilter(exams, { unit: 'u2', course: 'CS 160' })).toHaveLength(0);
});

it('[R-UX-041] P-43: lists each class of a department once, in the order seen', () => {
  expect(coursesIn(exams, 'u1')).toEqual(['CS 160', 'CS 150']);
});

it("[R-UX-041] P-43: falls back to All when the remembered department or class is not the worker's", () => {
  const units = [cs, math];
  expect(effectiveFilter({ unit: 'u9', course: 'CS 160' }, units, exams)).toEqual({
    unit: ALL,
    course: ALL,
  });
  expect(effectiveFilter({ unit: 'u1', course: 'MATH 150' }, units, exams)).toEqual({
    unit: 'u1',
    course: ALL,
  });
  expect(effectiveFilter({ unit: 'u1', course: 'CS 150' }, units, exams)).toEqual({
    unit: 'u1',
    course: 'CS 150',
  });
});

it('[R-UX-041] P-43: reads a remembered filter safely, and holds nothing but an id and a course code', () => {
  expect(readFilter({ getItem: () => '{"unit":"u2","course":"MATH 150"}' })).toEqual({
    unit: 'u2',
    course: 'MATH 150',
  });
  expect(readFilter({ getItem: () => 'not json' })).toEqual({ unit: ALL, course: ALL });
  expect(readFilter({ getItem: () => null })).toEqual({ unit: ALL, course: ALL });
  expect(readFilter({ getItem: () => '{"unit":5}' })).toEqual({ unit: ALL, course: ALL });
});

it('[R-UX-041] T-57: clearing forgets the remembered filter, and a blocked storage is no error', () => {
  const removed: string[] = [];
  clearFilter({ removeItem: (k) => void removed.push(k) });
  expect(removed).toEqual(['scheduler.filter']);
  expect(() =>
    clearFilter({
      removeItem: () => {
        throw new Error('blocked');
      },
    }),
  ).not.toThrow();
});
