import type { AuditEntry, PlatformCtx } from './types';

/** One audit entry for an owner action on the trial org. */
export function entry(
  owner: PlatformCtx,
  action: string,
  target: string,
  after: unknown,
  at: string,
): AuditEntry {
  return { actorId: owner.uid, action, target, before: null, after, at };
}
