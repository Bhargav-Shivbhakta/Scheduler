/** One worker membership a job found: the unit it is in and the person. */
export interface AccessRow {
  readonly path: string;
  readonly unitPath: string;
  readonly personId: string;
  readonly startsAt: string;
  readonly endsAt: string;
  readonly kind: string;
  readonly noticeSentFor: string | null;
}

/** Where the next page starts: the ordering value of the last row and its full path (tie-break). */
export type Cursor = readonly [string, string];
export interface Page {
  readonly rows: readonly AccessRow[];
  /** Null on the last page. */
  readonly next: Cursor | null;
}

/** What the access jobs and callables read outside a transaction (all paths are full paths). */
export interface AccessSource {
  /** Memberships whose worker role is open and whose access ended at or before `nowIso`, oldest first. */
  ended(nowIso: string, limit: number, after?: Cursor): Promise<Page>;
  /** Open worker memberships whose access ends in `(nowIso, untilIso]`, oldest first. */
  endingBetween(nowIso: string, untilIso: string, limit: number, after?: Cursor): Promise<Page>;
  /** Open worker memberships whose access started in `[sinceIso, nowIso]`. */
  startedBetween(sinceIso: string, nowIso: string, limit: number, after?: Cursor): Promise<Page>;
  /** Worker memberships of a term, for re-applying the term's end in pages. */
  termWorkers(
    unitPath: string,
    termId: string,
    after: string | null,
    limit: number,
  ): Promise<string[]>;
  adminsOf(unitPath: string): Promise<string[]>;
  zoneOf(orgId: string): Promise<string>;
  /** The org term's last day, or null when the term does not exist. */
  termEndsOn(orgId: string, termId: string): Promise<string | null>;
  /** The last day of the term that includes this org-zone date, or null when none does (P-68). */
  termEndContaining(orgId: string, date: string): Promise<string | null>;
  /** The org-zone date of the unit's last event inside the term, or null when it has none. */
  lastEventOn(unitPath: string, termId: string, zone: string): Promise<string | null>;
  /** The term that includes `today` (or the next to start) and the unit's offering IDs in it. */
  currentOfferings(
    unitPath: string,
    today: string,
  ): Promise<{ termId: string; ids: string[] } | null>;
}
