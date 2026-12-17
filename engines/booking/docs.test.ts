import { describe, expect, it } from 'vitest';
import { parseAssignment, parseBooking, parseSlot } from './docs';
import { isBookingError, viaRules } from './errors';
import { parseEventPath, parsePersonPath, parseSlotPath, parseUnitPath } from './paths';
import { asRecord, isId, nowMs, requireCount, requireId, requireInstant } from './validate';
import { emptyBooking, slotDoc } from './testing.fakes';

const booked = {
  slotPath: 'orgs/o1/units/u1/events/e1/slots/s1',
  unitId: 'u1',
  eventId: 'e1',
  startsAt: 10,
  endsAt: 20,
  minutes: 90,
  bufferMinutes: 15,
  eventVersion: 3,
};

describe('stored document parsers fail closed (1/3)', () => {
  it('accepts the shapes Booking writes', () => {
    expect(parseSlot(slotDoc()).state).toBe('open');
    expect(parseAssignment(undefined)).toEqual({
      assigneeId: null,
      hostIds: [],
      claimedAt: null,
    });
    expect(
      parseBooking(emptyBooking({ assignments: [booked], activeHold: { slotPath: 'p', until: 5 } }))
        .assignments,
    ).toHaveLength(1);
  });

  it('refuses a slot with any missing or wrong field', () => {
    for (const bad of [
      undefined,
      null,
      [],
      { ...slotDoc(), state: 'x' },
      { ...slotDoc(), unitId: '' },
      { ...slotDoc(), startsAt: 'x' },
      { ...slotDoc(), locationIds: [1] },
      { ...slotDoc(), held: 'yes' },
      { ...slotDoc(), creditMinutes: Number.NaN },
      { ...slotDoc(), version: -1 },
      { ...slotDoc(), offeringId: undefined },
      { ...slotDoc(), closeOutBlocked: undefined },
      { ...slotDoc(), closeOutBlocked: 'no' },
    ])
      expect(() => parseSlot(bad)).toThrowError(
        expect.objectContaining({ code: 'RECORD_INVALID' }),
      );
  });
});

describe('the sweep flag is required on every slot', () => {
  it('[R-CHK-023] refuses a slot with no closeOutBlocked field, or a non-boolean one', () => {
    const without = Object.fromEntries(
      Object.entries(slotDoc()).filter(([k]) => k !== 'closeOutBlocked'),
    );
    for (const bad of [without, { ...slotDoc(), closeOutBlocked: undefined }])
      expect(() => parseSlot(bad)).toThrowError(
        expect.objectContaining({ code: 'RECORD_INVALID' }),
      );
    for (const bad of [null, 'false', 0, 1])
      expect(() => parseSlot({ ...slotDoc(), closeOutBlocked: bad })).toThrowError(
        expect.objectContaining({ code: 'RECORD_INVALID' }),
      );
    expect(parseSlot({ ...slotDoc(), closeOutBlocked: true }).closeOutBlocked).toBe(true);
  });
});

describe('stored document parsers fail closed (2/3)', () => {
  it('refuses an assignment with a wrong field', () => {
    const ok = {
      assigneeId: 'w1',
      hostIds: ['h1'],
      claimedAt: '2027-01-01T00:00:00.000Z',
    };
    expect(parseAssignment(ok)).toEqual(ok);
    for (const bad of [
      null,
      { ...ok, assigneeId: 5 },
      { ...ok, claimedAt: 'x' },
      { ...ok, hostIds: 'h1' },
    ])
      expect(() => parseAssignment(bad)).toThrowError(
        expect.objectContaining({ code: 'RECORD_INVALID' }),
      );
  });
});

describe('stored document parsers fail closed (3/3)', () => {
  it('refuses a booking record with a wrong field, a bad assignment, hold or busy pattern', () => {
    for (const bad of [
      null,
      emptyBooking({ assignments: 'x' }),
      emptyBooking({ pendingSurveyCount: 1.5 }),
      emptyBooking({ holdsDayKey: 5 }),
      emptyBooking({ enrolledOfferingIds: [5] }),
      emptyBooking({ assignments: [null] }),
      emptyBooking({ assignments: [{ ...booked, endsAt: 5 }] }),
      emptyBooking({ assignments: [{ ...booked, minutes: -1 }] }),
      emptyBooking({ assignments: [{ ...booked, slotPath: 5 }] }),
      emptyBooking({ activeHold: 5 }),
      emptyBooking({ activeHold: { slotPath: 5, until: 1 } }),
    ])
      expect(() => parseBooking(bad)).toThrowError(
        expect.objectContaining({ code: 'RECORD_INVALID' }),
      );
    expect(() =>
      parseBooking(emptyBooking({ busyIntervals: [{ kind: 'once', startsAt: 9, endsAt: 1 }] })),
    ).toThrowError(expect.objectContaining({ code: 'INVALID_INPUT' }));
  });
});

describe('small validators (1/3)', () => {
  it('validates IDs, counts, instants, clocks and records', () => {
    expect(isId('a_b-1')).toBe(true);
    for (const bad of ['', 'a/b', '__proto__', 5, 'x'.repeat(65)]) expect(isId(bad)).toBe(false);
    expect(() => requireId('a b', 'thing')).toThrow(/thing/);
    expect(requireCount(3, 'n', 1, 5)).toBe(3);
    for (const bad of [0.5, Number.NaN, '3', 9, null])
      expect(() => requireCount(bad, 'n', 1, 5)).toThrow(/whole number/);
    expect(requireInstant('2027-03-10T18:00:00.000Z', 'time')).toBe(Date.UTC(2027, 2, 10, 18));
    for (const bad of ['2027-03-10', 5, undefined, '2027-03-10T18:00:00Z'])
      expect(() => requireInstant(bad, 'time')).toThrow(/UTC time/);
    expect(nowMs(() => new Date(5))).toBe(5);
    for (const bad of [undefined, () => 5, () => new Date('x')])
      expect(() => nowMs(bad)).toThrow(/clock/);
    expect(asRecord([])).toBeUndefined();
    expect(asRecord({ a: 1 })).toEqual({ a: 1 });
  });
});

describe('small validators (2/3)', () => {
  it('parses paths and refuses look-alikes', () => {
    expect(parseSlotPath('orgs/o1/units/u1/events/e1/slots/s1')).toEqual({
      orgId: 'o1',
      unitId: 'u1',
      eventId: 'e1',
      slotId: 's1',
    });
    expect(parseEventPath('orgs/o1/units/u1/events/e1')).toEqual({
      orgId: 'o1',
      unitId: 'u1',
      eventId: 'e1',
    });
    expect(parsePersonPath('orgs/o1/people/p1')).toEqual({ orgId: 'o1', pid: 'p1' });
    expect(parseUnitPath('orgs/o1/units/u1')).toEqual({ orgId: 'o1', unitId: 'u1' });
    for (const bad of [
      'orgs/__proto__/units/u1',
      'orgs/o1/units/u1/',
      5,
      undefined,
      'orgs/o1/units/u1/events/e1/slots/s1/x',
    ])
      expect(() => parseUnitPath(bad)).toThrow(/path/);
    expect(() => parseSlotPath('orgs/o1/units/u1/events/__proto__/slots/s1')).toThrow(/slot path/);
  });
});

describe('small validators (3/3)', () => {
  it('turns only Rules errors into INVALID_INPUT and recognises Booking errors', () => {
    const rules = Object.assign(new Error('bad policy'), { name: 'RulesError' });
    expect(() =>
      viaRules(() => {
        throw rules;
      }),
    ).toThrowError(expect.objectContaining({ code: 'INVALID_INPUT', message: 'bad policy' }));
    expect(() =>
      viaRules(() => {
        throw new TypeError('other');
      }),
    ).toThrow(TypeError);
    expect(viaRules(() => 7)).toBe(7);
    try {
      parseSlot(null);
    } catch (e) {
      expect(isBookingError(e)).toBe(true);
    }
    expect(isBookingError(new Error('x'))).toBe(false);
  });
});
