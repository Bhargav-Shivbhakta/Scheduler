import { useState } from 'react';
import { toApiError } from '../api/errors';
import type { OpenExam } from '../api/types';
import { useApp } from '../app/ctx';
import { fmt, S } from '../copy';
import { formatTime } from '../time';
import type { Message } from './claim-flow';

/** Survey hold: reserves one spot for 2 minutes. It never lifts the survey step. */
export function useHold(): {
  message: Message | undefined;
  hold: (exam: OpenExam) => Promise<void>;
} {
  const { api, session } = useApp();
  const [message, setMessage] = useState<Message | undefined>(undefined);
  const hold = async (exam: OpenExam): Promise<void> => {
    if (exam.holdSlotPath === null) return;
    try {
      const r = await api.hold(exam.holdSlotPath);
      const time = formatTime(r.holdUntil, session.timeZone);
      setMessage({ kind: 'ok', text: fmt(S.hold.held, { time }) });
    } catch (e) {
      setMessage({ kind: 'error', text: toApiError(e).message });
    }
  };
  return { message, hold };
}
