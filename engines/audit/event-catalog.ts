/**
 * The payload fields of the domain events that more than one engine depends on. The emitting
 * engine's tests prove the real event carries exactly these fields; the consuming engine's tests
 * build its input from this list, so neither side can drift without a failing test (T-51).
 * Engines never import each other for this: both import the catalog from the Audit engine.
 */
export const EVENT_PAYLOAD_FIELDS = {
  'slot.moved': ['minutes', 'noticeMinutes', 'path', 'personId'],
  'slot.reopened': ['path', 'unitId', 'version'],
  'attendance.checkedIn': ['eventPath', 'method', 'path', 'personId'],
  'attendance.noShow': ['confirmUntil', 'contestUntil', 'eventPath', 'path', 'personId'],
  'attendance.contested': ['decideBy', 'eventPath', 'path', 'personId'],
  'attendance.corrected': ['eventPath', 'outcome', 'path', 'personId'],
} as const satisfies Record<string, readonly string[]>;

export type CatalogEventType = keyof typeof EVENT_PAYLOAD_FIELDS;

/** True when `payload` has exactly the cataloged fields (order does not matter). */
export function matchesCatalog(type: CatalogEventType, payload: unknown): boolean {
  if (typeof payload !== 'object' || payload === null) return false;
  const keys = Object.keys(payload).sort();
  const want = EVENT_PAYLOAD_FIELDS[type];
  return keys.length === want.length && keys.every((k, i) => k === want[i]);
}
