import type { UnitPolicy } from '../rules';
import type { CalendarTx } from './ports';
import type { EventDoc, OfferingDoc } from './types';
/** The unit policy; only the fields the policy validator knows are read (other settings stay). */
export declare function loadUnitPolicy(tx: CalendarTx, orgId: string, unitId: string): Promise<UnitPolicy>;
/** The organization's IANA time zone; it must exist and be valid (never defaulted). */
export declare function loadTimeZone(tx: CalendarTx, orgId: string, now: Date): Promise<string>;
/** Loads one event and refuses a stored document that is not shaped like an event. */
export declare function loadEvent(tx: CalendarTx, path: string): Promise<EventDoc>;
export declare function loadOffering(tx: CalendarTx, path: string): Promise<OfferingDoc>;
/** Every room must exist in the organization's locations (`orgs/{o}/locations/{id}`). */
export declare function requireRooms(tx: CalendarTx, orgId: string, ids: readonly string[]): Promise<void>;
