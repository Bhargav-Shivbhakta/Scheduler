import type { BusyBlock } from './types';
export declare const MAX_EVENT_DAYS = 14;
/** Safe non-negative whole number; anything else (NaN, undefined, negative, fraction) throws. */
export declare function count(name: string, v: unknown): number;
/** A finite, whole-millisecond instant. */
export declare function instant(name: string, v: unknown): number;
export declare function text(name: string, v: unknown): string;
export declare function oneOf<T extends string>(name: string, v: unknown, allowed: readonly T[]): T;
export declare function flag(name: string, v: unknown): boolean;
export declare function list(name: string, v: unknown): readonly unknown[];
export declare function record(name: string, v: unknown): Record<string, unknown>;
/** An interval with start before end, spanning at most MAX_EVENT_DAYS. */
export declare function interval(name: string, start: unknown, end: unknown, capped?: boolean): [number, number];
/** Validates the busy-block shape (decision T-17); throws INVALID_INPUT. */
export declare function busyBlock(raw: unknown): BusyBlock;
