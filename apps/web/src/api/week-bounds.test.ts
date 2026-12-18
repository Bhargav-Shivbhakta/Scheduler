import { expect, it } from 'vitest';
import { hoursBetween, weekBounds } from './week-bounds';
import { mondayOf, recentMondays, todayIn } from './week';

const LA = 'America/Los_Angeles';

it('[R-UX-087] the week of the spring clock change is 167 hours and the week of the autumn change is 169', () => {
  const spring = weekBounds('2027-03-08', LA);
  const autumn = weekBounds('2027-11-01', LA);
  expect(hoursBetween(spring.startsAt, spring.endsAt)).toBe(167);
  expect(hoursBetween(autumn.startsAt, autumn.endsAt)).toBe(169);
  expect(spring).toEqual({
    startsAt: '2027-03-08T08:00:00.000Z',
    endsAt: '2027-03-15T07:00:00.000Z',
  });
  expect(autumn).toEqual({
    startsAt: '2027-11-01T07:00:00.000Z',
    endsAt: '2027-11-08T08:00:00.000Z',
  });
});

it('[R-UX-087] an ordinary week is 168 hours', () => {
  const w = weekBounds('2027-01-04', LA);
  expect(hoursBetween(w.startsAt, w.endsAt)).toBe(168);
});

it('[R-UX-087] the weeks offered follow the organization zone, not the zone of the device', () => {
  // Sunday 22:00 in Los Angeles is already Monday 15:00 in Tokyo.
  const instant = Date.parse('2027-03-07T06:00:00Z');
  const org = todayIn(instant, LA);
  const device = todayIn(instant, 'Asia/Tokyo');
  expect(org).toBe('2027-03-06');
  expect(device).toBe('2027-03-07');
  expect(mondayOf(org)).toBe('2027-03-01');
  expect(recentMondays(org, 2)).toEqual(['2027-03-01', '2027-02-22']);
});
