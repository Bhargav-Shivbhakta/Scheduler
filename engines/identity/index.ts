export { describeEngine } from './engine-info';
export type { EngineInfo } from './engine-info';
export {
  compactClaims,
  flagsOf,
  rolesOf,
  ROLE_BITS,
  MAX_UNIT_CLAIMS,
  MAX_CLAIMS_BYTES,
} from './claims';
export type { ClaimIdentity, ClaimMembership } from './claims';
export { IdentityError, isIdentityError } from './errors';
export type { IdentityErrorCode } from './errors';
export { requireHostOf, requireRole } from './guards';
export type { EventLike } from './guards';
export type { AuthPort, DocTx, IdentityDeps, VerifiedToken } from './ports';
export { closeMembership } from './close-role';
export type { CloseScope, RoleCloseResult } from './close-role';
export { setGradingDefault } from './grading-default';
export type { GradingChange } from './grading-default';
export { membershipChangedEvent } from './membership-event';
export type { MembershipChangedInput } from './membership-event';
export { releaseOnRemoval } from './removal';
export type { RemovalResult } from './removal';
export { deriveHostsFromSchedule, upsertPeopleFromRoster } from './roster';
export type { GrantSummary } from './people';
export { resolveSession, resolveSessionChecked } from './session';
export { beforeSignIn } from './signin';
export type { ProviderEntry, SignInDecision, SignInEvent } from './signin';
export { activateOrg, grantOrgAdmin, resolvePlatformOwner, revokeOrgAdmin } from './platform';
export type { ActivateInput } from './platform';
export { hasMfa } from './mfa';
export type { MfaEvidence } from './mfa';
export { appointAdmin, createUnit } from './units';
export type { CreateUnitInput } from './units';
export type {
  AuditEntry,
  Claims,
  Ctx,
  PlatformCtx,
  DomainEvent,
  MembershipDoc,
  OrgDoc,
  PersonDoc,
  Role,
  UnitDoc,
  UnitRole,
  Written,
} from './types';
