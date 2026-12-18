/** The only fields a health audit entry or event may carry: paths, keys, counts and short labels. */
const FIELDS: ReadonlySet<string> = new Set([
  'checkId',
  'cause',
  'targetPath',
  'unitPath',
  'runDate',
  'status',
  'value',
  'nights',
  'count',
  'personId',
  'kind',
  'basis',
]);

/** The allow-list keeps reports and entries to counts, paths and codes (R-HLT-008). */
// @rule R-HLT-008
export const allowHealthField = (path: string): boolean => FIELDS.has(path);

export const HEALTH_ACTOR = 'system';
