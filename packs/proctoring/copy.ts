/**
 * Proctoring wording for the notices the Notifications engine words generically. Each entry
 * replaces the engine's default sentence of the same kind and fills the same `{slots}`. The text
 * is Legal's, word for word (T2-009/010/011 spec pre-review I9-2).
 */
export const PROCTORING_COPY: Readonly<Record<string, string>> = {
  removal_notice:
    'Your proctoring access in {unit} for {term} ended on {date}. Shifts released: {shifts}. If this is a mistake, contact your coordinator.',
};
