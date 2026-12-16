export type RulesErrorCode = 'INVALID_INPUT';
/** Typed error; the message is a plain sentence. */
export declare class RulesError extends Error {
    readonly code: RulesErrorCode;
    constructor(code: RulesErrorCode, message: string);
}
export declare function invalidInput(message: string): RulesError;
export declare function isRulesError(value: unknown): value is RulesError;
