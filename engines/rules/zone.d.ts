export interface LocalParts {
    readonly year: number;
    readonly month: number;
    readonly day: number;
    readonly minuteOfDay: number;
}
export declare function localParts(instant: number, timeZone: string): LocalParts;
/** Local calendar date `YYYY-MM-DD` in the given time zone. */
export declare function localDateKey(instant: number, timeZone: string): string;
/**
 * UTC instant of a local date and minute-of-day (minute 1440 is the next local midnight).
 * A local time that does not exist (the spring-forward gap, for example 02:30 on the day the
 * clocks jump from 02:00 to 03:00) maps to the same wall time before the jump (01:30), one
 * hour earlier than a forward mapping. Ambiguous times (fall back) map to the first pass.
 */
export declare function zonedToUtc(dateKey: string, minuteOfDay: number, timeZone: string): number;
/** ISO weekday (1 = Monday ... 7 = Sunday) of a `YYYY-MM-DD` date. */
export declare function isoWeekday(dateKey: string): number;
/** The local date `n` days after a `YYYY-MM-DD` date. */
export declare function addDays(dateKey: string, n: number): string;
