import type { PendingHostCallableName } from '../types';

/**
 * The host reads that T2-019 adds. They are NOT deployed on main yet, so they stay apart from
 * `FUNCTION_ID`, whose test compares every entry with the deployed exports (R-UX-053). When T2-019
 * merges, each entry moves into `function-ids.ts`. Names follow Firebase's `group-key`.
 */
export const HOST_FUNCTION_ID: Readonly<Record<PendingHostCallableName, string>> = {
  'events.listHosted': 'events-listHosted',
  'offerings.listHosted': 'offerings-listHosted',
  'locations.list': 'locations-list',
  'attendance.hostView': 'attendance-hostView',
};
