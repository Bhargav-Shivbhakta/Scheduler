import { invalidInput } from './errors';
import type { OrgPolicy, Tier, UnitPolicy } from './types';

export const DEFAULT_TIERS: readonly Tier[] = [
  { maxHeadcount: 30, slots: 1 },
  { maxHeadcount: 70, slots: 2 },
  { maxHeadcount: 110, slots: 3 },
  { maxHeadcount: null, slots: 4 },
];

export const DEFAULT_UNIT_POLICY: UnitPolicy = {
  tiers: DEFAULT_TIERS,
  weeklyClaimCap: 3,
  dailyShiftCap: 1,
  lockDays: 7,
  alertHours: [72, 48, 24],
  bufferMinutes: 15,
  roundToMinutes: 30,
  lateDropHours: 24,
};

/** Default platform ceiling for the hour limits: 20 hours, in minutes (decision T-20). */
export const DEFAULT_CEILING_MINUTES = 1200;

export const DEFAULT_ORG_POLICY: OrgPolicy = {
  softWeeklyMinutes: 1200,
  hardWorkWeeklyMinutes: 1200,
  workweekStartDay: 1,
};

const UNIT_KEYS = Object.keys(DEFAULT_UNIT_POLICY);
const ORG_KEYS = Object.keys(DEFAULT_ORG_POLICY);

function isInt(v: unknown): v is number {
  return typeof v === 'number' && Number.isSafeInteger(v);
}

function requireInt(name: string, v: unknown, min: number): number {
  if (!isInt(v) || v < min)
    throw invalidInput(`${name} must be a whole number of at least ${min}.`);
  return v;
}

function asRecord(input: unknown, keys: readonly string[]): Record<string, unknown> {
  if (typeof input !== 'object' || input === null || Array.isArray(input)) {
    throw invalidInput('The policy update must be an object.');
  }
  for (const k of Object.keys(input)) {
    if (!keys.includes(k)) throw invalidInput(`${k} is not a policy setting.`);
  }
  return input as Record<string, unknown>;
}

function parseTiers(v: unknown): Tier[] {
  if (!Array.isArray(v) || v.length === 0) throw invalidInput('tiers must be a non-empty list.');
  let prevMax = 0;
  let prevSlots = 1;
  return v.map((raw: unknown, i: number) => {
    const t = asRecord(raw, ['maxHeadcount', 'slots']);
    const last = i === v.length - 1;
    const maxHeadcount =
      last && t['maxHeadcount'] === null
        ? null
        : requireInt('maxHeadcount', t['maxHeadcount'], prevMax + 1);
    if (last && maxHeadcount !== null)
      throw invalidInput('The last tier must have no upper limit.');
    const slots = requireInt('slots', t['slots'], prevSlots);
    if (maxHeadcount !== null) prevMax = maxHeadcount;
    prevSlots = slots;
    return { maxHeadcount, slots };
  });
}

function parseAlertHours(v: unknown): number[] {
  if (!Array.isArray(v)) throw invalidInput('alertHours must be a list.');
  const hours = v.map((h: unknown) => requireInt('alertHours entry', h, 1));
  if (hours.slice(1).some((h, i) => h >= (hours[i] as number))) {
    throw invalidInput('alertHours must be strictly decreasing.');
  }
  return hours;
}

/** Validate a complete unit policy; throws RulesError INVALID_INPUT. */
// @rule R-CLM-030
export function validateUnitPolicy(input: unknown): UnitPolicy {
  const p = asRecord(input, UNIT_KEYS);
  const tiers = parseTiers(p['tiers']);
  return {
    tiers,
    weeklyClaimCap: requireInt('weeklyClaimCap', p['weeklyClaimCap'], 1),
    dailyShiftCap: requireInt('dailyShiftCap', p['dailyShiftCap'], 1),
    lockDays: requireInt('lockDays', p['lockDays'], 0),
    alertHours: parseAlertHours(p['alertHours']),
    bufferMinutes: requireInt('bufferMinutes', p['bufferMinutes'], 0),
    roundToMinutes: requireInt('roundToMinutes', p['roundToMinutes'], 1),
    lateDropHours: requireInt('lateDropHours', p['lateDropHours'], 0),
  };
}

/** Apply a partial update to a policy and validate the result. */
export function updateUnitPolicy(current: UnitPolicy, patch: unknown): UnitPolicy {
  return validateUnitPolicy({ ...current, ...asRecord(patch, UNIT_KEYS) });
}

/**
 * Validate an organization policy. Both hour limits must be at most `ceilingMinutes`, and the
 * hard limit must not exceed the soft limit. `workweekStartDay` defaults to 1 when absent.
 *
 * This engine has no roles: the CALLER must supply the ceiling. Only the platform owner may
 * raise it above the default 1200, and the caller audits every change (decision T-20).
 */
// @rule R-HRS-037, R-HRS-038, R-HRS-039, R-CLM-030
export function validateOrgPolicy(
  input: unknown,
  ceilingMinutes: number = DEFAULT_CEILING_MINUTES,
): OrgPolicy {
  const ceiling = requireInt('ceilingMinutes', ceilingMinutes, 1);
  const p = asRecord(input, ORG_KEYS);
  const soft = requireInt('softWeeklyMinutes', p['softWeeklyMinutes'], 1);
  const hard = requireInt('hardWorkWeeklyMinutes', p['hardWorkWeeklyMinutes'], 1);
  const start = p['workweekStartDay'] === undefined ? 1 : p['workweekStartDay'];
  const workweekStartDay = requireInt('workweekStartDay', start, 1);
  if (workweekStartDay > 7) throw invalidInput('workweekStartDay must be 1 to 7.');
  if (soft > ceiling || hard > ceiling) {
    throw invalidInput('An hour limit is above the platform ceiling.');
  }
  if (hard > soft) throw invalidInput('The hard limit cannot be above the soft limit.');
  return { softWeeklyMinutes: soft, hardWorkWeeklyMinutes: hard, workweekStartDay };
}

export function updateOrgPolicy(
  current: OrgPolicy,
  patch: unknown,
  ceilingMinutes: number = DEFAULT_CEILING_MINUTES,
): OrgPolicy {
  return validateOrgPolicy({ ...current, ...asRecord(patch, ORG_KEYS) }, ceilingMinutes);
}
