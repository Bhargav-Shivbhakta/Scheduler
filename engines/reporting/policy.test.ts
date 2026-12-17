import { expect, it } from 'vitest';
import {
  describeEngine,
  isReportingError,
  updateReportingPolicy,
  validateReportingPolicy,
} from './index';
import { codeOf } from './testing.fakes';

it('[R-RPT-017] defaults to a calendar-month pay period, deadline day 1 and no reminder', () => {
  expect(validateReportingPolicy({})).toEqual({
    payPeriod: 'calendar_month',
    timesheetDeadlineDay: 1,
    monthEndReminder: false,
  });
});

it('[R-RPT-017] accepts a valid change and refuses everything else', async () => {
  const on = validateReportingPolicy({ timesheetDeadlineDay: 3, monthEndReminder: true });
  expect(on).toEqual({
    payPeriod: 'calendar_month',
    timesheetDeadlineDay: 3,
    monthEndReminder: true,
  });
  expect(updateReportingPolicy(on, { timesheetDeadlineDay: 2 }).timesheetDeadlineDay).toBe(2);
  const bad = [
    null,
    [],
    { other: 1 },
    { payPeriod: 'weekly' },
    { timesheetDeadlineDay: 0 },
    { timesheetDeadlineDay: 29 },
    { timesheetDeadlineDay: '1' },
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
