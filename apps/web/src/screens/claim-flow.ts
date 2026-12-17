import { useState } from 'react';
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
  readonly claim: (exam: OpenExam, confirm?: OverCapConfirm) => Promise<void>;
  readonly cancelOverCap: () => void;
}

/** One claim at a time. Results: assigned, full (with similar exams), busy, or a plain refusal. */
export function useClaimFlow(reload: () => void): ClaimFlow {
  const { api, session } = useApp();
  const tz = session.timeZone;
  const [busy, setBusy] = useState<string | null>(null);
  const [message, setMessage] = useState<Message | undefined>(undefined);
  const [similar, setSimilar] = useState<readonly OpenExam[] | undefined>(undefined);
  const [overCap, setOverCap] = useState<OverCapState | undefined>(undefined);

  const fail = (error: ApiError, exam: OpenExam) => {
    logEvent('CLAIM_REFUSED', error.code);
    if (error.code === 'NEEDS_HOUR_REASON' || error.code === 'NEEDS_OVER_CAP_REQUEST') {
      if (error.details.overCap !== undefined) {
        setOverCap({ exam, numbers: error.details.overCap });
        return;
      }
    }
    if (error.code === 'SLOT_TAKEN') {
      setSimilar(error.details.similar ?? []);
      reload();
    }
    setMessage({ kind: 'error', text: error.message });
  };

  const claim = async (exam: OpenExam, confirm?: OverCapConfirm): Promise<void> => {
    if (busy !== null) return;
    setBusy(exam.eventPath);
    setMessage(undefined);
    setSimilar(undefined);
    try {
      const retry = () => setMessage({ kind: 'info', text: S.exams.retrying });
      const result = await api.claim(exam.eventPath, confirm, retry);
      setOverCap(undefined);
      setMessage({ kind: 'ok', text: claimedText(exam, result, tz) });
      reload();
    } catch (e) {
      fail(toApiError(e), exam);
    } finally {
      setBusy(null);
    }
  };
  return { busy, message, similar, overCap, claim, cancelOverCap: () => setOverCap(undefined) };
}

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
