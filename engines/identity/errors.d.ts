export type IdentityErrorCode = 'NOT_AUTHORIZED' | 'INVALID_INPUT' | 'SESSION_EXPIRED' | 'MFA_REQUIRED';
/** Typed error; the message is a plain sentence and never contains tokens or secrets. */
export declare class IdentityError extends Error {
    readonly code: IdentityErrorCode;
    constructor(code: IdentityErrorCode, message: string);
}
export declare function notAuthorized(message?: string): IdentityError;
export declare function invalidInput(message: string): IdentityError;
export declare function isIdentityError(value: unknown): value is IdentityError;
export declare function sessionExpired(): IdentityError;
export declare function mfaRequired(): IdentityError;
