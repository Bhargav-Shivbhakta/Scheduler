/**
 * The only files in the functions app that may read attendance records, by exact name. A new
 * file is NOT exempt because its name starts with `attendance-`: add it here with a reason
 * (T-60). Both R-CHK-019 scans use this one list.
 */
export const ATTENDANCE_FILES = [
  'attendance-functions.ts',
  'attendance-handlers.ts',
  'attendance-keys.ts',
  // The T2-016 callables and the walk-in name search: thin wiring over Attendance's own functions
  'attendance-handlers-window.ts',
  'attendance-request.ts',
  'attendance-walkin-directory.ts',
  'attendance-confirmation-stands.ts',
  'attendance-source.ts',
  // Reporting's adapter: Attendance's own audited and own-record reads only (no direct documents)
  'attendance-summary-facts.ts',
  'attendance-summary-source.ts',
];
