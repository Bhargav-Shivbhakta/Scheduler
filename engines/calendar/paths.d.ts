export interface EventRef {
    readonly orgId: string;
    readonly unitId: string;
    readonly eventId: string;
}
export declare function parseEventPath(path: unknown): EventRef;
export declare function parseOfferingPath(path: unknown): {
    orgId: string;
    unitId: string;
    id: string;
};
export declare const unitPathOf: (orgId: string, unitId: string) => string;
export declare const eventPathOf: (orgId: string, unitId: string, id: string) => string;
export declare const policyPathOf: (orgId: string, unitId: string) => string;
export declare const profilePathOf: (orgId: string) => string;
export declare const personPathOf: (orgId: string, pid: string) => string;
export declare const busyCollectionOf: (orgId: string, pid: string) => string;
