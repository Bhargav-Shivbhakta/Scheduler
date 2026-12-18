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
export { IdentityError, isIdentityError, notAuthorized } from './errors';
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
export { normalizeSdsuEmail, emailHmac } from './trial-email';
export { TrialRefusal, isTrialRefusal } from './trial-errors';
export type { TrialRefusalCode } from './trial-errors';
export { checkEmailSend, linkExpired, addressWait, LIMITS, LINK_VALID_MS } from './trial-link';
export type { EmailSendEvent } from './trial-link';
export { beforeTrialSignIn } from './trial-signin';
export { beforeOwnerSignIn } from './trial-owner-signin';
export type { OwnerSignInEvent, OwnerSignInDecision } from './trial-owner-signin';
export type { TrialSignInEvent, TrialSignInConfig } from './trial-signin';
export {
  deletionNotice,
  refuseInTrial,
  requireTrialFeaturesOff,
  requireTrialSignIn,
  trialDatesValid,
  MAX_TRIAL_DAYS,
} from './trial-org';
export type { DeletionNotice, RuntimeEnv, TrialOffFeature } from './trial-org';
export { trialGateMissing, TRIAL_GATE_PATH } from './trial-gate';
export type { TrialGateDoc } from './trial-gate';
export { acknowledgeTrialNotice, requireTrialNotice, TRIAL_NOTICE_VERSION } from './trial-notice';
export { addTester, MAX_TESTERS } from './trial-admin';
export { setGateDate } from './trial-gate-date';
export type { AddTesterInput, TesterGrant, TrialAdminCfg } from './trial-admin';
export { removeTester, lapsedInvites, erasePath, ERASE_WITHIN_DAYS } from './trial-remove';
export type { EraseRecord } from './trial-remove';
export {
  requireNotOwnerRole,
  requireOwnerListHealthy,
  pepperCanary,
  CANARY_INPUT,
  OWNER_LIST_ALERT,
  PLATFORM_OWNERS_PATH,
} from './trial-owner';
export type { SessionOptions } from './session';
export { listTesters, setTesterRoles } from './trial-roster';
export type { TesterRow } from './trial-roster';
export {
  eraseTester,
  erasePending,
  eraseOverdue,
  purgeOverdue,
  destructionPath,
} from './trial-erase';
export type { Destruction } from './trial-erase';
export { eraseQueuePath } from './trial-remove';
export {
  MAX_ACCESS_TERMS,
  RECORDS_ONLY_DAYS,
  accessState,
  effectiveRoles,
  inRecordsWindow,
  isRecordsOnly,
  parseWorkerAccess,
} from './access-window';
export type { AccessState } from './access-window';
export { closeExpiredWorker } from './access-close';
export type { ExpiredClose } from './access-close';
export { endEarly, extendAccess } from './access-manage';
export { reopenAccess } from './access-reopen';
export { markEndingNoticeSent } from './access-notice';
export type { NoticeMark } from './access-notice';
export type { AccessChanged } from './access-manage';
export { addTemporary, MAX_ADDS_PER_DAY } from './access-temp';
export type { TermLimit } from './access-ceiling';
export type { AddedTemporary } from './access-temp';
export { applyTermEnd, setTermAccessEnd } from './access-term-admin';
export type { TermEndSet, TermReapplied } from './access-term-admin';
export { MAX_DAYS_AFTER_TERM, unitTermPath } from './access-term';
export type { UnitTermDoc } from './access-term';
export { planAccessMigration } from './access-migrate';
export type { MigrationPlan, MigrationRow } from './access-migrate';
export { endExclusive, lastDayOf, startOfDay, todayIn } from './access-time';
export { END_EARLY_REASONS, EXTEND_REASONS, REOPEN_REASONS, SEVEN_DAYS_MS } from './access-guard';
export type { WorkerAccess } from './types';
