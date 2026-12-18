/**
 * The payload fields of the domain events that more than one engine depends on. The emitting
 * engine's tests prove the real event carries exactly the required fields (and only those or the
 * optional ones); the consuming engine's tests build their input from this list, so neither side
 * can drift without a failing test (T-51, T-58). Engines never import each other for this: both
 * import the catalog from the Audit engine.
 */
export const EVENT_PAYLOAD_FIELDS = {
  'slot.moved': ['minutes', 'noticeMinutes', 'path', 'personId'],
  'slot.reopened': ['path', 'unitId', 'version'],
  'slot.holdEnded': ['path', 'reason', 'state'],
  'slot.released': ['minutes', 'path', 'personId', 'reason', 'state'],
  'slot.unassigned': ['minutes', 'path', 'personId', 'reason', 'state'],
  'membership.changed': ['active', 'orgId', 'personId', 'previousRoles', 'roles', 'unitId'],
  'person.removed': ['orgId', 'personId', 'unitId'],
  'person.shiftsReleased': ['orgPath', 'personId', 'startsAt', 'termId', 'unitId'],
  'ledger.overLimitAfterCorrection': ['personId', 'slotPath', 'unitId', 'weekKey'],
  'attendance.checkedIn': ['eventPath', 'method', 'path', 'personId'],
  'attendance.noShow': ['confirmUntil', 'contestUntil', 'eventPath', 'path', 'personId'],
  'attendance.contested': ['decideBy', 'eventPath', 'path', 'personId'],
  'attendance.corrected': ['eventPath', 'outcome', 'path', 'personId'],
  'attendance.lateCleared': ['eventPath', 'path', 'personId'],
  'attendance.lateContested': ['decideBy', 'eventPath', 'path', 'personId'],
  'attendance.lateRejected': ['eventPath', 'path', 'personId'],
  'attendance.walkInAmended': ['eventPath', 'path', 'personId'],
  'attendance.notRun': ['eventPath'],
  'attendance.windowOpened': ['eventPath'],
  'attendance.confirmUndone': ['confirmationId', 'eventPath', 'personId'],
  'attendance.walkInRequested': ['eventPath', 'expiresAt', 'path', 'personId'],
  'attendance.walkInRefused': ['eventPath'],
  'attendance.walkInNeedsConfirmation': [
    'eventPath',
    'expiresAt',
    'offeringPath',
    'personId',
    'termId',
  ],
  'attendance.walkInDecided': [
    'eventPath',
    'originalAbsent',
    'outcome',
    'path',
    'personId',
    'walkInId',
  ],
  'attendance.markOnlyRun': ['eventPath'],
  'attendance.windowExtended': ['eventPath'],
  'attendance.notHereReported': ['eventPath'],
} as const satisfies Record<string, readonly string[]>;

/** Fields an emitter may add on some paths (a membership change may name its `termId`; a drop says if it was `late`). */
export const EVENT_OPTIONAL_FIELDS: Readonly<Partial<Record<CatalogEventType, readonly string[]>>> =
  {
    'membership.changed': ['termId', 'reason'],
    'person.shiftsReleased': ['reason'],
    'slot.released': ['late', 'noticeMinutes'],
    'attendance.checkedIn': ['confirmationId', 'confirmedAt'],
    'slot.unassigned': ['late', 'noticeMinutes'],
  };

export type CatalogEventType = keyof typeof EVENT_PAYLOAD_FIELDS;

/** True when `payload` has every cataloged field and no field outside the catalog and its optional list. */
export function matchesCatalog(type: CatalogEventType, payload: unknown): boolean {
  if (typeof payload !== 'object' || payload === null) return false;
  const keys = Object.keys(payload);
  const need: readonly string[] = EVENT_PAYLOAD_FIELDS[type];
  const may = [...need, ...(EVENT_OPTIONAL_FIELDS[type] ?? [])];
  return need.every((k) => keys.includes(k)) && keys.every((k) => may.includes(k));
}
