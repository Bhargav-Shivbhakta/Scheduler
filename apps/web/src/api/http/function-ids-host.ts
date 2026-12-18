import type { HostCallableName } from '../types';

/**
 * The Cloud Functions behind the host callables. They are NEW (T2-016, T3-002 spec "Callables"):
 * none is deployed on main yet, so they are kept apart from `FUNCTION_ID`, whose test compares
 * every entry with the deployed exports (R-UX-053). Names follow Firebase's `group-key`.
 * When a function lands it moves into `function-ids.ts`.
 */
export const HOST_FUNCTION_ID: Readonly<Record<HostCallableName, string>> = {
  'events.listHosted': 'events-listHosted',
  'offerings.listHosted': 'offerings-listHosted',
  'locations.list': 'locations-list',
  'events.create': 'events-create',
  'events.update': 'events-update',
  'events.cancel': 'events-cancel',
  'slots.hostSlots': 'slots-hostSlots',
  'attendance.window': 'attendance-window',
  'attendance.hostView': 'attendance-hostView',
  'attendance.code': 'attendance-code',
  'attendance.extend': 'attendance-extend',
  'attendance.confirm': 'attendance-confirm',
  'attendance.unconfirm': 'attendance-unconfirm',
  'attendance.walkInSearch': 'attendance-walkInSearch',
  'attendance.walkIn': 'attendance-walkIn',
  'attendance.confirmNotRun': 'attendance-confirmNotRun',
};
