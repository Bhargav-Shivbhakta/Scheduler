import { expect, it } from 'vitest';
import {
  describeEngine,
  isReportingError,
  updateReportingPolicy,
  validateReportingPolicy,
} from './index';
import { codeOf } from './testing.fakes';

it('[R-RPT-017] defaults to a calendar-month pay period, deadline day 1, approver deadline day 5 and no reminder', () => {
  expect(validateReportingPolicy({})).toEqual({
    payPeriod: 'calendar_month',
    timesheetDeadlineDay: 1,
    approverDeadlineDay: 5,
    monthEndReminder: false,
  });
});

it('[R-RPT-017] accepts a valid change and refuses everything else', async () => {
  const on = validateReportingPolicy({ timesheetDeadlineDay: 3, monthEndReminder: true });
  expect(on).toEqual({
    payPeriod: 'calendar_month',
    timesheetDeadlineDay: 3,
    approverDeadlineDay: 5,
    monthEndReminder: true,
  });
  expect(updateReportingPolicy(on, { timesheetDeadlineDay: 2 }).timesheetDeadlineDay).toBe(2);
  expect(updateReportingPolicy(on, { approverDeadlineDay: 9 }).approverDeadlineDay).toBe(9);
  const bad = [
    null,
    [],
    { other: 1 },
    { payPeriod: 'weekly' },
    { timesheetDeadlineDay: 0 },
    { timesheetDeadlineDay: 29 },
    { timesheetDeadlineDay: '1' },
    { approverDeadlineDay: 1 },
    { approverDeadlineDay: 29 },
    { approverDeadlineDay: 2.5 },
    { timesheetDeadlineDay: 6 },
    { timesheetDeadlineDay: Number.NaN },
    { monthEndReminder: 1 },
  ];
  for (const b of bad)
    expect(await codeOf(Promise.resolve().then(() => validateReportingPolicy(b)))).toBe(
      'INVALID_INPUT',
    );
  expect(await codeOf(Promise.resolve().then(() => updateReportingPolicy(on, null)))).toBe(
    'INVALID_INPUT',
  );
});

it('describes itself and types its errors', () => {
  expect(describeEngine().name).toBe('reporting');
  expect(isReportingError(new Error('x'))).toBe(false);
});
