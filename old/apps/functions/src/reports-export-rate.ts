import type { Ctx } from '@scheduler/engine-identity';

/** The server-only export-rate document of one person. */
export const exportRatePath = (ctx: Pick<Ctx, 'orgId' | 'pid'>): string =>
  `orgs/${ctx.orgId}/people/${ctx.pid}/exportRate/current`;
