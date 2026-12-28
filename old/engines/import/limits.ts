/** R-IMP-014: 5 MB per upload, 20 000 rows, 50 MB once unzipped. */
export const MAX_FILE_BYTES = 5 * 1024 * 1024;
export const MAX_ROWS = 20_000;
export const MAX_UNZIPPED_BYTES = 50 * 1024 * 1024;
export const MAX_COLUMNS = 80;
export const MAX_CELL_CHARS = 400;
export const MAX_ZIP_ENTRIES = 2_000;
/** Header row must be within the first rows of the sheet (R-IMP-004). */
export const HEADER_SEARCH_ROWS = 12;
/** Rows per staging chunk and per commit step; keeps every transaction under 500 writes. */
export const COURSE_CHUNK = 50;
export const ROSTER_CHUNK = 4;
export const REMOVALS_PER_STEP = 5;
export const MAX_SECTIONS = 12;
export const MAX_PATTERNS = 40;
export const STAGE_DOCS_PER_TX = 200;
export const MAX_ISSUES = 500;
/** An ONLINE lecture with at least this many students needs a instructor's confirmation. */
export const LARGE_ONLINE_MIN = 50;
/** Abandoned imports (and their staged rows) are deleted after 7 days. */
export const ABANDON_DAYS = 7;
export const MAX_REMOVALS = 2_000;
/** Second confirmation when removals exceed 10% of the roster or 20 people. */
export const REMOVAL_PERCENT = 10;
/** A roster commit that adds more than this many people, or over half the roster, needs the typed count (T-61 (2)). */
export const ADDITION_COUNT = 25;
export const ADDITION_PERCENT = 50;
export const REMOVAL_COUNT = 20;
export const PURGE_DOCS_PER_TX = 400;
export const MAX_TERMS = 100;
export const MAX_BUSY_BLOCKS = 300;
export const SUBJECTS_PER_ENTRY = 10;
export const IMPORT_CATEGORY = 'imports';
export const ENROLLMENT_PAGE = 100;
/** Retention category of a worker's own enrollment record (T-54 (14)); the org's schedule gives its days. */
export const ENROLLMENT_CATEGORY = 'enrollment';
