import { useRef, useState } from 'react';
import { toApiError, type ApiError } from '../api/errors';
import type { OpenExam, OverCapConfirm, OverCapNumbers } from '../api/types';
import { useApp } from '../app/ctx';
import { fmt, S } from '../copy';
import { logEvent } from '../log';
import { formatDateTime, formatRange } from '../time';

export interface Message {
  readonly kind: 'ok' | 'error' | 'info';
  readonly text: string;
}

export interface OverCapState {
  readonly exam: OpenExam;
  readonly numbers: OverCapNumbers;
}

export interface ClaimFlow {
  readonly busy: string | null;
  readonly message: Message | undefined;
  /** Set only after SLOT_TAKEN; an empty list means no similar exam is open. */
  readonly similar: readonly OpenExam[] | undefined;
  readonly overCap: OverCapState | undefined;
  /** The exam whose "I'm not enrolled" confirmation is being asked (P-42). */
  readonly enrolment: OpenExam | undefined;
  readonly claim: (exam: OpenExam, confirm?: OverCapConfirm) => Promise<void>;
  readonly cancelOverCap: () => void;
  readonly confirmEnrolment: () => void;
  readonly cancelEnrolment: () => void;
}

function useClaimState() {
  const [busy, setBusy] = useState<string | null>(null);
  const [message, setMessage] = useState<Message | undefined>(undefined);
  const [similar, setSimilar] = useState<readonly OpenExam[] | undefined>(undefined);
  const [overCap, setOverCap] = useState<OverCapState | undefined>(undefined);
  const [enrolment, setEnrolment] = useState<OpenExam | undefined>(undefined);
  return {
    busy,
    setBusy,
    message,
    setMessage,
    similar,
    setSimilar,
    overCap,
    setOverCap,
    enrolment,
    setEnrolment,
  };
}

type ClaimState = ReturnType<typeof useClaimState>;

/** What each refusal does on screen: ask a question, open the over-20 request, or say why. */
function refuse(st: ClaimState, reload: () => void, error: ApiError, exam: OpenExam): void {
  logEvent('CLAIM_REFUSED', error.code);
  if (error.code === 'NOT_ENROLLED_CONFIRMATION_REQUIRED') return st.setEnrolment(exam);
  const numbers = error.details.overCap;
  if (numbers !== undefined && OVER_CAP_CODES.includes(error.code)) {
    return st.setOverCap({ exam, numbers });
  }
  if (error.code === 'SLOT_TAKEN') {
    st.setSimilar(error.details.similar ?? []);
    reload();
  }
  st.setMessage({ kind: 'error', text: error.message });
}

/** One claim at a time. Results: assigned, full (with similar exams), busy, or a plain refusal. */
export function useClaimFlow(reload: () => void): ClaimFlow {
  const { api, session } = useApp();
  const st = useClaimState();
  // Courses confirmed in this visit, so the same question is not asked twice (the server keeps it too).
  const confirmed = useRef(new Set<string>());
  const claim = async (exam: OpenExam, confirm?: OverCapConfirm): Promise<void> => {
    if (st.busy !== null) return;
    st.setBusy(exam.eventPath);
    st.setMessage(undefined);
    st.setSimilar(undefined);
    try {
      const retry = () => st.setMessage({ kind: 'info', text: S.exams.retrying });
      const options = {
        ...(confirm === undefined ? {} : { overCap: confirm }),
        ...(confirmed.current.has(exam.courseCode) ? { notEnrolledConfirmed: true as const } : {}),
      };
      const result = await api.claim(exam.eventPath, options, retry);
      st.setOverCap(undefined);
      st.setMessage({ kind: 'ok', text: claimedText(exam, result, session.timeZone) });
      reload();
    } catch (e) {
      refuse(st, reload, toApiError(e), exam);
    } finally {
      st.setBusy(null);
    }
  };
  const confirmEnrolment = () => {
    const exam = st.enrolment;
    if (exam === undefined) return;
    confirmed.current.add(exam.courseCode);
    st.setEnrolment(undefined);
    void claim(exam);
  };
  return {
    ...st,
    claim,
    cancelOverCap: () => st.setOverCap(undefined),
    confirmEnrolment,
    cancelEnrolment: () => st.setEnrolment(undefined),
  };
}

const OVER_CAP_CODES: readonly string[] = ['NEEDS_HOUR_REASON', 'NEEDS_OVER_CAP_REQUEST'];

function claimedText(
  exam: OpenExam,
  result: { state: string; existing: boolean; expiresAt?: string },
  tz: string,
): string {
  const when = formatDateTime(exam.startsAt, tz);
  if (result.state === 'requested' && result.expiresAt !== undefined) {
    return fmt(S.overcap.sent, { title: exam.title, time: formatDateTime(result.expiresAt, tz) });
  }
  const template = result.existing ? S.exams.alreadyHeld : S.exams.assigned;
  return fmt(template, { title: exam.title, when });
}

export const whenOf = (exam: OpenExam, tz: string): string =>
  formatRange(exam.startsAt, exam.endsAt, tz);
