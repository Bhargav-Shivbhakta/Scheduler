export type CalendarErrorCode = 'INVALID_INPUT' | 'VERSION_CONFLICT' | 'EVENT_LOCKED' | 'EVENT_CHANGING' | 'EVENT_NOT_LOCKED' | 'EVENT_STARTED';
/** Typed error; the message is a plain sentence and never contains record contents. */
export declare class CalendarError extends Error {
    readonly code: CalendarErrorCode;
    constructor(code: CalendarErrorCode, message: string);
}
export declare function invalidInput(message: string): CalendarError;
export declare function isCalendarError(value: unknown): value is CalendarError;
/** Runs a Rules call and turns its typed error into this engine's INVALID_INPUT. */
export declare function viaRules<T>(call: () => T): T;
