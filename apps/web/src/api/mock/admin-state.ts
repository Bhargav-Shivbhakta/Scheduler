import type { Mutable } from './state';
import type {
  AdminSession,
  AttentionItem,
  ExamRow,
  ImportIssue,
  Member,
  OverCapRow,
  GateItem,
  Tester,
  WalkInRow,
} from '../types';

export const ORG_ID = 'o1';
export const MOCK_DOMAIN = 'example.edu';
export const OWNER_TESTER = `owner.tester@${MOCK_DOMAIN}`;
/** The last day of the current term (P-68): access never goes past it. */
export const TERM_END = '2027-05-21';
export const TERM_ID = 'term-2027-spring';

export interface Job {
  readonly importId: string;
  readonly unitId: string;
  readonly kind: 'schedule' | 'enrollment' | 'roster';
  readonly startedAt: string;
  status: 'review' | 'committing' | 'committed' | 'refused' | 'failed';
  done: number;
  total: number;
  issues: Mutable<ImportIssue>[];
  removals: number;
  additions: number;
  polls: number;
}

/** What the mock server knows about coordinators and admins (generated names only). */
export interface AdminMock {
  who: AdminSession | undefined;
  requests: Mutable<OverCapRow & { unitId: string }>[];
  walkIns: Mutable<WalkInRow & { unitId: string }>[];
  /** `own` marks an item about the signed-in coordinator's own record: the server never lists it. */
  attention: (AttentionItem & { unitId: string; own?: boolean })[];
  members: Mutable<Member & { unitId: string }>[];
  exams: (ExamRow & { unitId: string })[];
  testers: Tester[];
  /** The trial setup checks: two are dated by the owner, the rest are set by operations. */
  gate: Mutable<GateItem>[];
  jobs: Job[];
  trialEndsOn: string;
  gateIncomplete: boolean;
  enrolmentPending: boolean;
  slowCommit: boolean;
  /** The next import start is refused for holding grades (scenario `refusedFile`). */
  refusedFile: boolean;
  /** Over-20 requests come without their numbers (scenario `noNumbers`). */
  noNumbers: boolean;
  /** Every audited read and change, as `kind:target` (no names), for tests. */
  audit: string[];
  disclosures: string[];
  csvLog: number[];
  addLog: number[];
  uploads: number;
  /** The Legal notice the server puts on every summary (R13-2 b). */
  noticeText: string;
}

export const unitPath = (unitId: string): string => `orgs/${ORG_ID}/units/${unitId}`;
