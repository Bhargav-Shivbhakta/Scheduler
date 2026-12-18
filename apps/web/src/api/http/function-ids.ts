import type { WorkerCallableName } from '../types';

/**
 * The deployed Cloud Function behind every web callable name (R-UX-053). The browser reaches it
 * at `/api/<id>` through a Hosting rewrite. `slots.claim` is Booking's `claimAny`, and the
 * calendar-link callables live under `calendarFeedToken`. A test compares this table with the
 * function exports of `apps/functions`.
 */
export const FUNCTION_ID: Readonly<Record<WorkerCallableName, string>> = {
  'slots.listOpen': 'slots-listOpen',
  'slots.listMine': 'slots-listMine',
  'slots.claim': 'slots-claimAny',
  'slots.drop': 'slots-drop',
  'slots.resolveMove': 'slots-resolveMove',
  'slots.hold': 'slots-hold',
  'busy.list': 'busy-list',
  'busy.add': 'busy-add',
  'busy.remove': 'busy-remove',
  'attendance.checkIn': 'attendance-checkIn',
  'attendance.contest': 'attendance-contest',
  'hours.mine': 'hours-mine',
  'prefs.get': 'prefs-get',
  'prefs.update': 'prefs-update',
  'calendar.rotateToken': 'calendarFeedToken-rotate',
  'calendar.revoke': 'calendarFeedToken-revoke',
  'devices.register': 'devices-register',
  'devices.unregister': 'devices-unregister',
  'notices.change': 'notices-change',
  'reports.myRecords': 'reports-myRecords',
  'trial.acknowledge': 'trial-acknowledge',
  'trialAdmin.list': 'trialAdmin-list',
  'trialAdmin.add': 'trialAdmin-add',
  'trialAdmin.remove': 'trialAdmin-remove',
  'trialAdmin.setRoles': 'trialAdmin-setRoles',
  'trialAdmin.setGateDate': 'trialAdmin-setGateDate',
  'enrolment.confirm': 'enrolment-confirm',
  'enrolment.status': 'enrolment-status',
};
