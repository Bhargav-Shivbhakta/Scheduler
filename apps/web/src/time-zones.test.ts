import { describe, expect, it } from 'vitest';
import {
  deviceRange,
  formatDateTime,
  formatRange,
  formatTime,
  offsetMinutes,
  zoneAbbr,
} from './time';

const LA = 'America/Los_Angeles';
const NY = 'America/New_York';

describe('R-UX-052: times in the organization zone, with its name, and the device line', () => {
  it('[R-UX-052] names the zone: PST in winter, PDT in summer', () => {
    expect(zoneAbbr('2026-12-16T18:00:00Z', LA)).toBe('PST');
    expect(zoneAbbr('2026-07-01T17:00:00Z', LA)).toBe('PDT');
    expect(formatTime('2026-12-18T18:00:00Z', LA)).toBe('10:00 AM PST');
    expect(formatDateTime('2026-07-01T17:00:00Z', LA)).toBe('Wed, Jul 1, 10:00 AM PDT');
  });

  it('[R-UX-052] a device set to another zone gets a second line on its own clock', () => {
    const line = deviceRange('2026-12-18T18:00:00Z', '2026-12-18T19:50:00Z', LA, NY);
    expect(line).toBe('Fri, Dec 18, 1:00 to 2:50 PM');
    // The first line stays in the organization's zone whatever the device says.
    expect(formatRange('2026-12-18T18:00:00Z', '2026-12-18T19:50:00Z', LA)).toBe(
      'Fri, Dec 18, 10:00 to 11:50 AM PST',
    );
  });

  it('[R-UX-052] a device on the same clock gets no second line, even under another zone name', () => {
    expect(deviceRange('2026-12-18T18:00:00Z', '2026-12-18T19:50:00Z', LA, LA)).toBeUndefined();
    // Phoenix has no daylight time, so in July it shows the same clock as Los Angeles.
    expect(
      deviceRange('2026-07-01T17:00:00Z', '2026-07-01T19:00:00Z', LA, 'America/Phoenix'),
    ).toBeUndefined();
    expect(
      deviceRange('2026-12-18T18:00:00Z', '2026-12-18T19:00:00Z', LA, 'America/Phoenix'),
    ).toBeDefined();
  });

  it('[R-UX-052] a device far away shows the device date when the day differs', () => {
    const line = deviceRange('2026-12-18T18:00:00Z', '2026-12-18T19:00:00Z', LA, 'Asia/Tokyo');
    expect(line).toBe('Sat, Dec 19, 3:00 to 4:00 AM');
  });
});

describe('R-UX-052: daylight saving and midnight', () => {
  it('[R-UX-052] spring forward: the range names both zones across the missing hour', () => {
    // 2026-03-08: 2:00 AM PST becomes 3:00 AM PDT.
    expect(formatRange('2026-03-08T09:30:00Z', '2026-03-08T11:30:00Z', LA)).toBe(
      'Sun, Mar 8, 1:30 AM PST to 4:30 AM PDT',
    );
    expect(offsetMinutes(Date.parse('2026-03-08T09:30:00Z'), LA)).toBe(-480);
    expect(offsetMinutes(Date.parse('2026-03-08T11:30:00Z'), LA)).toBe(-420);
    expect(formatRange('2026-03-08T17:00:00Z', '2026-03-08T19:00:00Z', LA)).toBe(
      'Sun, Mar 8, 10:00 AM to 12:00 PM PDT',
    );
  });

  it('[R-UX-052] fall back: the repeated hour is told apart by its zone name', () => {
    // 2026-11-01: 2:00 AM PDT becomes 1:00 AM PST, so 1:30 AM happens twice.
    expect(formatRange('2026-11-01T08:30:00Z', '2026-11-01T09:30:00Z', LA)).toBe(
      'Sun, Nov 1, 1:30 AM PDT to 1:30 AM PST',
    );
    expect(formatTime('2026-11-01T08:30:00Z', LA)).toBe('1:30 AM PDT');
    expect(formatTime('2026-11-01T09:30:00Z', LA)).toBe('1:30 AM PST');
  });

  it('[R-UX-052] an exam that crosses midnight names the second day', () => {
    expect(formatRange('2026-12-17T07:00:00Z', '2026-12-17T09:00:00Z', LA)).toBe(
      'Wed, Dec 16, 11:00 PM to Thu, Dec 17, 1:00 AM PST',
    );
    // The device line is also a midnight crossing on its own clock.
    expect(deviceRange('2026-12-17T07:00:00Z', '2026-12-17T09:00:00Z', LA, NY)).toBe(
      'Thu, Dec 17, 2:00 to 4:00 AM',
    );
  });
});
