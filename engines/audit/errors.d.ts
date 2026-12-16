export type AuditErrorCode = 'INVALID_INPUT' | 'PERMISSION_DENIED' | 'ALREADY_EXISTS' | 'NOT_SUPPORTED_YET';
/** Typed error; the message is a plain sentence and never contains entry contents. */
export declare class AuditError extends Error {
    readonly code: AuditErrorCode;
    constructor(code: AuditErrorCode, message: string);
}
export declare function invalidInput(message: string): AuditError;
export declare function permissionDenied(message?: string): AuditError;
export declare function alreadyExists(message: string): AuditError;
export declare function notSupportedYet(message: string): AuditError;
export declare function isAuditError(value: unknown): value is AuditError;
