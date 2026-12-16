/**
 * Workweek key `YYYY-Www` of the local date on which an instant falls in the organization's
 * time zone. With the default start day (1, Monday) this is the ISO week. For another start
 * day the local date is shifted so the workweek lines up with an ISO week, so keys stay
 * unique per workweek. An event counts in the week it starts. DST is handled by reading the
 * local date, not by adding 24-hour blocks.
 */
export declare function weekKeyFor(instant: number, timeZone: string, workweekStartDay?: number): string;
