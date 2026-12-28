/**
 * The fixed list of message templates. A message names one of these kinds and carries IDs and
 * codes only (`fields`); text is rendered at send time (`render.ts`). Content classes (Legal
 * N10-1): `staffing` text may show course, kind, day, time, room and the number still needed;
 * `personal` text about a person's own record is content-free in push titles, bodies and email
 * subjects; `coordinator` text never names a worker and carries no minutes.
 */
export type ContentClass = 'staffing' | 'personal' | 'coordinator';
export type Audience = 'worker' | 'host' | 'unit_admin' | 'org_admin';
export const CHANNELS = ['push', 'email'] as const;
export type Channel = (typeof CHANNELS)[number];

export interface Template {
  readonly cls: ContentClass;
  /** The unit role the recipient must still hold when the message is sent (Legal N10-2). */
  readonly audience: Audience;
  /** The person may mute it (R-NOT-009). Urgent alerts and required notices never are. */
  readonly mutable: boolean;
  /** Required notice (Legal N10-4): email always, push held only when the shift is over 12 h away. */
  readonly required: boolean;
  /** Workers race to claim it: quiet hours are the organization's and apply to everyone. */
  readonly competitive: boolean;
  /** May still be sent after the person lost the role (removal notice, own released shifts). */
  readonly allowInactive: boolean;
  /** Email is always among them (R-NOT-001); push is added for people who race or must see it. */
  readonly channels: readonly Channel[];
  /** The only keys `data` may carry. */
  readonly fields: readonly string[];
}

const EMAIL: readonly Channel[] = ['email'];

const base = {
  mutable: false,
  required: false,
  competitive: false,
  allowInactive: false,
  channels: CHANNELS,
  fields: ['path'],
} as const;

const staffing = (extra: Partial<Template> = {}): Template => ({
  ...base,
  cls: 'staffing',
  audience: 'worker',
  competitive: true,
  ...extra,
});
const personal = (extra: Partial<Template> = {}): Template => ({
  ...base,
  cls: 'personal',
  audience: 'worker',
  ...extra,
});
const coordinator = (audience: Audience, extra: Partial<Template> = {}): Template => ({
  ...base,
  cls: 'coordinator',
  audience,
  ...extra,
});

export const TEMPLATES = {
  slots_open: staffing({ mutable: true }),
  unfilled_72: staffing(),
  unfilled_48: staffing(),
  unfilled_24: staffing(),
  slot_reopened: staffing(),
  host_unfilled_24: coordinator('host', { channels: EMAIL }),
  admin_unfilled_24: coordinator('unit_admin', { channels: EMAIL }),
  host_slot_reopened: coordinator('host', { mutable: true, channels: EMAIL }),
  host_event_changed: coordinator('host', { required: true, channels: EMAIL }),
  host_event_cancelled: coordinator('host', { required: true, channels: EMAIL }),
  slot_claimed: personal({ mutable: true }),
  // The reminder before an event; its switch is real, the sender is a later task (T-80).
  event_reminder: personal({ mutable: true }),
  shift_released: personal({ required: true, allowInactive: true, fields: ['path', 'item'] }),
  shift_changed: personal({ required: true }),
  allocation_changed: personal({ required: true, fields: ['unitId', 'weekKey'] }),
  overcap_decided: personal({ required: true, fields: ['path', 'item'] }),
  removal_notice: personal({
    required: true,
    allowInactive: true,
    fields: ['unitId', 'endedOn', 'termId', 'source'],
  }),
  // Access window notices (P-49, T2-014). All required; the dates are read from the membership at send time.
  access_welcome: personal({ required: true, fields: ['unitId'] }),
  access_ending: personal({ required: true, fields: ['unitId'] }),
  access_extended: personal({ required: true, fields: ['unitId'] }),
  access_reopened: personal({ required: true, fields: ['unitId'] }),
  access_endedEarly: personal({ required: true, fields: ['unitId', 'count'] }),
  access_ended: personal({ required: true, allowInactive: true, fields: ['unitId'] }),
  access_ending_admin: coordinator('unit_admin', { required: true, fields: ['unitId', 'count'] }),
  weekly_summary: personal({ mutable: true, fields: ['weekKey'] }),
  checkin_by_host: personal({ required: true, fields: ['path', 'confirmationId'] }),
  no_checkin_recorded: personal({
    required: true,
    fields: ['path', 'confirmUntil', 'contestUntil'],
  }),
  contest_decided: personal({
    required: true,
    allowInactive: true,
    fields: ['path', 'outcome'],
  }),
  contest_decide_by: coordinator('unit_admin', { required: true, fields: ['unitId', 'path'] }),
  contest_opened: coordinator('unit_admin', { required: true, fields: ['unitId', 'path'] }),
  contest_escalated: coordinator('org_admin', { required: true, fields: ['unitId', 'path'] }),
  contest_overdue: personal({ required: true, allowInactive: true, fields: ['path'] }),
  review_overcap: coordinator('unit_admin', { required: true, fields: ['unitId'] }),
  review_restore_skipped: coordinator('unit_admin', { required: true, fields: ['unitId'] }),
  review_over_soft_limit: coordinator('unit_admin', { required: true, fields: ['unitId'] }),
  review_kept_checked_in: coordinator('unit_admin', { required: true }),
  // T2-016 (decision T-79): the check-in window, a walk-in, a cleared lateness mark and a
  // correction that put a week over the limit. Required, so quiet hours never hold them.
  checkin_open: coordinator('host', { required: true }),
  checkin_not_run_host: coordinator('host', { required: true }),
  checkin_not_run_admin: coordinator('unit_admin', { required: true, fields: ['unitId', 'path'] }),
  late_cleared: personal({ required: true }),
  late_rejected: personal({ required: true }),
  walkin_original_absent: personal({ required: true }),
  walkin_pending_original: personal({ required: true }),
  walkin_covered_original: personal({ required: true }),
  walkin_amended_original: personal({ required: true }),
  walkin_confirm_needed: personal({
    required: true,
    fields: ['path', 'expiresAt', 'offeringPath', 'termId'],
  }),
  walkin_unresolved_original: personal({ required: true }),
  walkin_approved: personal({ required: true }),
  walkin_declined: personal({ required: true }),
  walkin_expired: personal({ required: true }),
  walkin_to_decide: coordinator('unit_admin', {
    required: true,
    fields: ['unitId', 'path', 'expiresAt'],
  }),
  walkin_refused_coordinator: coordinator('unit_admin', {
    required: true,
    fields: ['unitId', 'path'],
  }),
  review_correction_over_limit: coordinator('unit_admin', {
    required: true,
    fields: ['unitId'],
  }),
  correction_over_limit_worker: personal({
    required: true,
    fields: ['path', 'unitId', 'weekKey'],
  }),
} as const satisfies Record<string, Template>;

export type TemplateKind = keyof typeof TEMPLATES;

export const isTemplateKind = (value: unknown): value is TemplateKind =>
  typeof value === 'string' && Object.hasOwn(TEMPLATES, value);

/** The kinds a person may mute. */
export const MUTABLE_KINDS: readonly TemplateKind[] = (
  Object.keys(TEMPLATES) as TemplateKind[]
).filter((k) => TEMPLATES[k].mutable);

/** The unfilled-slot thresholds with a template (hours before the start). */
export const ALERT_THRESHOLDS = [72, 48, 24] as const;
export type AlertThreshold = (typeof ALERT_THRESHOLDS)[number];
export const alertKind = (hours: AlertThreshold): TemplateKind => `unfilled_${hours}`;
