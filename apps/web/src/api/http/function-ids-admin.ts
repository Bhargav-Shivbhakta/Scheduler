/**
 * The deployed Cloud Function behind each coordinator and admin callable that is on main (R-UX-080).
 * Callables whose server work is not merged yet (walk-ins, Needs attention, member lists,
 * `imports.get`, `events.listUnit`, `trialAdmin.*`) have no entry: the HTTP transport refuses them
 * with UNKNOWN and only the mock server answers them. A test checks this table against `apps/functions`.
 */
export const ADMIN_FUNCTION_ID: Readonly<Record<string, string>> = {
  'overcap.list': 'overcap-list',
  'overcap.get': 'overcap-get',
  'overcap.decide': 'overcap-decide',
  'reports.weeklySummary': 'reports-weeklySummary',
  'reports.weeklySummaryCsv': 'reports-weeklySummaryCsv',
  'reports.hours': 'reports-hours',
  'imports.uploadUrl': 'imports-uploadUrl',
  'imports.start': 'imports-start',
  'imports.issues': 'imports-issues',
  'imports.fix': 'imports-fix',
  'imports.previewHosts': 'imports-previewHosts',
  'imports.previewRemovals': 'imports-previewRemovals',
  'imports.commit': 'imports-commit',
  'imports.reinstate': 'imports-reinstate',
  'access.addTemporary': 'access-addTemporary',
  'access.extend': 'access-extend',
  'access.endEarly': 'access-endEarly',
};
