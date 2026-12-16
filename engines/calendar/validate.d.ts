export declare const MAX_LOCATIONS = 10;
export declare const MAX_EXTRA_SLOTS = 20;
export declare const MAX_EVENT_MINUTES = 1440;
/** A plain object whose keys are all in `allowed`; anything else (array, null, extra key) throws. */
export declare function exactKeys(data: unknown, allowed: readonly string[], what: string): Record<string, unknown>;
export declare function requireId(v: unknown, what: string): string;
/** A UTC instant like `2027-03-10T18:00:00.000Z`; returns epoch milliseconds. */
export declare function requireInstant(v: unknown, what: string): number;
export declare function requireCount(v: unknown, what: string, min: number, max: number): number;
export declare function requireFlag(v: unknown, what: string): boolean;
export declare function requireKind(v: unknown): string;
/** One to MAX_LOCATIONS distinct location IDs. */
export declare function requireLocations(v: unknown): string[];
/** The expected record version of an optimistic update. */
export declare function requireVersion(v: unknown): number;
/** An event must end after it starts and last at most one day. */
export declare function requireSpan(startsAt: number, endsAt: number): void;
export declare const iso: (ms: number) => string;
