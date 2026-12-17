import { useState } from 'react';
import type { OpenExam, Unit } from '../api/types';

export interface Filter {
  readonly unit: string;
  readonly course: string;
}
export const ALL = 'all';
const KEY = 'scheduler.filter';

/** Reads the last filter from this device. It holds a department id and a course code only. */
export function readFilter(storage: Pick<Storage, 'getItem'> = window.localStorage): Filter {
  try {
    const raw = JSON.parse(storage.getItem(KEY) ?? '{}') as Partial<Filter>;
    const unit = typeof raw.unit === 'string' ? raw.unit : ALL;
    const course = typeof raw.course === 'string' ? raw.course : ALL;
    return { unit, course };
  } catch {
    return { unit: ALL, course: ALL };
  }
}

/** Forgets the remembered filter. Called whenever a session ends, so the next person starts clean. */
export function clearFilter(storage: Pick<Storage, 'removeItem'> = window.localStorage): void {
  try {
    storage.removeItem(KEY);
  } catch {
    // Storage may be blocked; there is then nothing remembered to clear.
  }
}

/** A remembered filter that no longer matches the worker's own units or classes falls back to All. */
export function effectiveFilter(
  filter: Filter,
  units: readonly Unit[],
  exams: readonly OpenExam[],
): Filter {
  const unit = units.some((u) => u.id === filter.unit) ? filter.unit : ALL;
  const inUnit = exams.filter((e) => unit === ALL || e.unit.id === unit);
  const course = inUnit.some((e) => e.courseCode === filter.course) ? filter.course : ALL;
  return unit === ALL ? { unit, course: ALL } : { unit, course };
}

// @rule R-UX-041
export function applyFilter(exams: readonly OpenExam[], filter: Filter): OpenExam[] {
  return exams.filter(
    (e) =>
      (filter.unit === ALL || e.unit.id === filter.unit) &&
      (filter.course === ALL || e.courseCode === filter.course),
  );
}

/** The distinct courses open in a department, in first-seen order. */
export function coursesIn(exams: readonly OpenExam[], unit: string): string[] {
  const codes = exams.filter((e) => e.unit.id === unit).map((e) => e.courseCode);
  return [...new Set(codes)];
}

export function useFilter(): readonly [Filter, (next: Filter) => void] {
  const [filter, setFilter] = useState<Filter>(() => readFilter());
  const save = (next: Filter) => {
    window.localStorage.setItem(KEY, JSON.stringify(next));
    setFilter(next);
  };
  return [filter, save];
}
