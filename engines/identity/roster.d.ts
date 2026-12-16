import { type GrantSummary } from './people';
import type { IdentityDeps } from './ports';
import type { Ctx, Written } from './types';
/** Roster upload: creates people and grants the worker role; the only way to become a worker. */
export declare function upsertPeopleFromRoster(ctx: Ctx, unitPath: string, rows: unknown, deps: IdentityDeps): Promise<Written<GrantSummary>>;
/** Schedule import: creates people and grants the host role from the instructor field. */
export declare function deriveHostsFromSchedule(ctx: Ctx, unitPath: string, rows: unknown, deps: IdentityDeps): Promise<Written<GrantSummary>>;
