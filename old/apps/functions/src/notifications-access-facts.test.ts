import { afterEach, describe, expect, it } from 'vitest';
import { accessSlots, shiftsText } from './notifications-access-facts';
import { MemoryFirestore } from './memory-firestore.fakes';

const db = new MemoryFirestore();
db.seed('orgs/o/units/u1', { name: 'Chemistry' });
db.seed('orgs/o/public/profile', { timezone: 'America/Los_Angeles' });
const seed = (endsAt: string) =>
  db.seed('orgs/o/units/u1/memberships/p1', {
    workerAccess: { startsAt: '2027-03-01T08:00:00.000Z', endsAt },
  });
const slots = (kind: string, data: Record<string, unknown> = { unitId: 'u1' }) =>
  accessSlots(db.asFirestore(), 'o', kind, data, 'p1');

afterEach(() => {
  delete process.env['PRIVACY_CONTACT'];
  delete process.env['APP_BASE_URL'];
});

describe('access notice slots (1/2)', () => {
  it('[R-NOT-051] the end day is the last day of access, with the zone name of that day (PDT after spring forward)', async () => {
    seed('2027-03-15T07:00:00.000Z');
    expect(await slots('access_extended')).toEqual({
      unit: 'Chemistry',
      TZ: 'PDT',
      date: 'Sun, Mar 14, 2027',
    });
  });

  it('[R-NOT-051] after fall back the zone name is PST and the day is the real last day', async () => {
    seed('2027-11-08T08:00:00.000Z');
    expect(await slots('access_ending')).toMatchObject({ TZ: 'PST', date: 'Sun, Nov 7, 2027' });
  });

  it('[R-NOT-051] the end notice needs the privacy contact from the environment and fails closed without it', async () => {
    seed('2027-03-15T07:00:00.000Z');
    await expect(slots('access_ended')).rejects.toThrow('CONFIG_MISSING: PRIVACY_CONTACT');
    process.env['PRIVACY_CONTACT'] = 'the campus privacy office';
    expect(await slots('access_ended')).toMatchObject({
      PRIVACY_CONTACT: 'the campus privacy office',
    });
  });

  it('[R-NOT-050] the welcome carries both dates and the privacy link; the coordinator notice only the count', async () => {
    seed('2027-03-15T07:00:00.000Z');
    process.env['APP_BASE_URL'] = 'https://app.test';
    expect(await slots('access_welcome')).toMatchObject({
      startDate: 'Mon, Mar 1, 2027',
      endDate: 'Sun, Mar 14, 2027',
      privacyLink: 'https://app.test/privacy',
    });
    expect(await slots('access_ending_admin', { unitId: 'u1', count: 3 })).toEqual({
      unit: 'Chemistry',
      n: '3',
    });
  });
});

describe('access notice slots (2/2)', () => {
  it('[R-NOT-051] an unreadable window fails closed', async () => {
    db.seed('orgs/o/units/u1/memberships/p1', { workerAccess: { endsAt: 5 } });
    await expect(slots('access_extended')).rejects.toThrow('RECORD_INVALID');
  });

  it('[R-NOT-051] the shift count reads in the singular and the plural', () => {
    expect(shiftsText(1)).toBe('1 shift after that date was released');
    expect(shiftsText(3)).toBe('3 shifts after that date were released');
    expect(shiftsText(undefined)).toBe('0 shifts after that date were released');
  });
});
