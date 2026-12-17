import type { Locator, Page } from '@playwright/test';
import { claimIn } from './helpers';

/** Every sheet the worker screens open, and the control that opens it. */
export interface SheetCase {
  readonly name: string;
  readonly hash: string;
  readonly trigger: (page: Page) => Locator;
  readonly title: RegExp;
  readonly params?: string;
}

export const CASES: readonly SheetCase[] = [
  {
    name: 'drop',
    hash: '/slots',
    trigger: (p) => p.getByRole('button', { name: 'Drop this slot: Quiz, CS 107' }),
    title: /Drop Quiz, CS 107/,
  },
  {
    name: 'add to calendar',
    hash: '/slots',
    trigger: (p) => p.getByRole('button', { name: 'Add to calendar: Quiz, CS 107' }),
    title: /Add Quiz, CS 107 to your calendar/,
  },
  {
    name: 'correction reason',
    hash: '/slots',
    params: 'mockScenario=nocheckin',
    trigger: (p) => p.getByRole('button', { name: 'Ask for a correction: Final, CS 096' }),
    title: /Ask for a correction: Final, CS 096/,
  },
  {
    name: 'over-cap request',
    hash: '/exams',
    trigger: (p) => claimIn(p, 'Midterm 1, CS 150'),
    title: /Ask for approval/,
  },
  {
    name: 'enrolment',
    hash: '/exams',
    params: 'mockScenario=enrolment',
    trigger: (p) => claimIn(p, 'Midterm 2, CS 160'),
    title: /not enrolled in CS 160/,
  },
];
