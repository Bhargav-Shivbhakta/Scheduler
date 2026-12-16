export type HoursErrorCode = 'INVALID_INPUT' | 'LEDGER_INVALID' | 'LEDGER_CONFLICT' | 'WORK_NOT_FOUND' | 'NOT_A_MEMBER' | 'MEMBERSHIP_INVALID' | 'SAME_TRANSACTION' | 'HOUR_CAP_SOFT' | 'WEEK_IN_PAST';
/** Typed error; the message is a plain sentence and never contains record contents. */
export declare class HoursError extends Error {
    readonly code: HoursErrorCode;
    constructor(code: HoursErrorCode, message: string);
}
export declare const invalidInput: (message: string) => HoursError;
export declare const ledgerInvalid: (message: string) => HoursError;
export declare function isHoursError(value: unknown): value is HoursError;
/** Runs a Rules call and turns its typed error into this engine's INVALID_INPUT. */
export declare function viaRules<T>(call: () => T): T;
