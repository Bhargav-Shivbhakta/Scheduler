export const UNIT_PATH = 'orgs/o1/units/u1';
export const EVENT_PATH = `${UNIT_PATH}/events/e1`;
export const slotPath = (n: number) => `${EVENT_PATH}/slots/s${n}`;
const DAY = 86_400_000;

/** A Wednesday 18:00 UTC a week or more ahead, so the event is locked and not yet started. */
function startOfEvent(): number {
  const d = new Date(Date.now() + 10 * DAY);
  d.setUTCHours(18, 0, 0, 0);
  while (d.getUTCDay() !== 3) d.setTime(d.getTime() + DAY);
  return d.getTime();
}

export type Doc = [string, object];
const iso = (ms: number) => new Date(ms).toISOString();
const stamp = () => ({
  createdAt: iso(Date.now() - DAY),
  updatedAt: iso(Date.now() - DAY),
  updatedBy: 'system',
});

export function orgDocs(): Doc[] {
  return [
    ['orgs/o1', { slug: 'a', status: 'active' }],
    ['orgs/o1/public/profile', { name: 'Org', timezone: 'America/Los_Angeles' }],
    [
      'orgs/o1/policy/current',
      { softWeeklyMinutes: 1200, hardWorkWeeklyMinutes: 1200, workweekStartDay: 1 },
    ],
    [
      `${UNIT_PATH}/policies/current`,
      {
        tiers: [{ maxHeadcount: null, slots: 1 }],
        weeklyClaimCap: 3,
        dailyShiftCap: 1,
        lockDays: 7,
        alertHours: [72, 48, 24],
        bufferMinutes: 15,
        roundToMinutes: 30,
        lateDropHours: 24,
        surveyGate: true,
        checkInWindow: 15,
      },
    ],
    [
      `${UNIT_PATH}/offerings/off1`,
      { termId: 't1', hostIds: ['h1'], pattern: [], locationId: 'r1', enrollment: 40 },
    ],
  ];
}

function slotTemplate(times: { startsAt: string; endsAt: string }) {
  return {
    state: 'open',
    unitId: 'u1',
    eventId: 'e1',
    offeringId: 'off1',
    ...times,
    locationIds: ['r1'],
    held: false,
    closeOutBlocked: false,
    checkInClosesAt: iso(Date.parse(times.startsAt) + 600_000),
    creditMinutes: 90,
    version: 1,
    ...stamp(),
  };
}

export function eventDocs(slots: number): Doc[] {
  const start = startOfEvent();
  const times = { startsAt: iso(start), endsAt: iso(start + 3_600_000) };
  const locked = iso(Date.now() - 3 * DAY);
  const event = {
    offeringId: 'off1',
    unitId: 'u1',
    hostIds: ['h1'],
    kind: 'midterm',
    ...times,
    locationIds: ['r1'],
    inPerson: true,
    headcount: 40,
    requestedExtraSlots: 0,
    requiredSlots: slots,
    creditMinutes: 90,
    closeOutBlocked: false,
    shortNotice: false,
    status: 'locked',
    lockAt: locked,
    lockedAt: locked,
    alertsSent: [],
    changingSince: null,
    cancelling: false,
    cancelReason: null,
    version: 3,
    ...stamp(),
  };
  const slot = slotTemplate(times);
  const slotDocs = Array.from({ length: slots }, (_, i): Doc => [slotPath(i + 1), slot]);
  return [[EVENT_PATH, event], ...slotDocs];
}

const confirmation = () => ({
  offeringId: 'off1',
  termId: 't1',
  confirmedAt: stamp().updatedAt,
  textVersion: 'enrol-v1',
  category: 'enrolmentConfirmation',
});

export function workerDocs(w: string): Doc[] {
  return [
    [
      `${UNIT_PATH}/memberships/${w}`,
      {
        orgId: 'o1',
        personId: w,
        roles: ['worker'],
        workerAccess: {
          startsAt: '2020-01-01T00:00:00.000Z',
          endsAt: '2099-01-01T00:00:00.000Z',
          kind: 'term',
          termIds: [],
          setBy: 'import',
          noticeSentFor: null,
        },
        active: true,
        defaultGradingMinutesPerWeek: 600,
        ...stamp(),
      },
    ],
    [
      `orgs/o1/people/${w}/booking/t1`,
      {
        assignments: [],
        busyIntervals: [],
        enrolledOfferingIds: [],
        pendingSurveyCount: 0,
        activeHold: null,
        pending: [],
        holdsDayKey: null,
        holdsToday: 0,
        version: 1,
        updatedAt: stamp().updatedAt,
        updatedBy: 'import',
      },
    ],
    [`orgs/o1/people/${w}/enrolmentConfirmations/off1__t1`, confirmation()],
  ];
}
