export { describeEngine } from './engine-info';
export type { EngineInfo } from './engine-info';
export { HealthError, isHealthError } from './errors';
export type { HealthErrorCode } from './errors';
export { CHECKS, checkById } from './registry';
export { CHECK_IDS, ATTENTION_PAGE, MAX_OPEN_PER_UNIT } from './types';
export type {
  Audience,
  CheckDef,
  CheckId,
  CheckMode,
  CheckReport,
  Finding,
  FixInput,
  ItemCategory,
} from './types';
export { decideStart } from './schedule';
export type { StartDecision } from './schedule';
export { decideCloseOut, decideRebuild, decideRequeue, mayDelete } from './decisions';
export type {
  CloseOutDecision,
  CloseOutRow,
  HoldState,
  RebuildDecision,
  RequeueDecision,
  RequeueFact,
  WorkEntry,
} from './decisions';
export { runDueOrgs, tickOrg, executeRun } from './run';
export { attentionList, unwrapRead } from './attention-read';
export type { AttentionItemView, AttentionPage, ReadResult } from './attention-read';
export { upsertItem } from './attention';
export { allowHealthField } from './trail';
export type {
  CheckContext,
  CheckPage,
  CheckPort,
  HealthDeps,
  HealthLog,
  HealthRuntime,
  HealthScope,
  HealthTx,
  OrgFacts,
  OrgSource,
} from './ports';
