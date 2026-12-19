import { byOutcome, markRecordsOf, slotCounts } from './host-map';
import type { Input, CallableName, Output } from './types';
import type { ConfirmReason, NotRunAnswer } from './types-host';

type Call = <K extends CallableName>(name: K, input: Input<K>) => Promise<Output<K>>;

/** The host (professor) callables. Every one is a server call; nothing is queued offline. */
export function hostApi(call: Call) {
  return {
    listHosted: (input: Input<'events.listHosted'>) => call('events.listHosted', input),
    offerings: () => call('offerings.listHosted', {}),
    locations: (unitPath: string) => call('locations.list', { unitPath }),
    createEvent: (input: Input<'events.create'>) => call('events.create', input),
    updateEvent: (input: Input<'events.update'>) => call('events.update', input),
    cancelEvent: (input: Input<'events.cancel'>) => call('events.cancel', input),
    /** The server lists slot rows; the screens want the three counts. */
    hostSlots: async (eventPath: string) =>
      slotCounts(await call('slots.hostSlots', { eventPath })),
    window: (eventPath: string) => call('attendance.window', { eventPath }),
    hostView: (eventPath: string) => call('attendance.hostView', { eventPath }),
    code: (eventPath: string, personId: string) => call('attendance.code', { eventPath, personId }),
    extend: (eventPath: string) => call('attendance.extend', { eventPath }),
    markPresent: async (input: Input<'attendance.confirm'>) => ({
      records: markRecordsOf(input.personIds, await call('attendance.confirm', input)),
    }),
    /** `undone` is false when there was nothing to undo; the screen says "Undone" only for true. */
    undoMark: async (checkinPath: string) =>
      (await call('attendance.unconfirm', { checkinPath })).undone,
    walkInSearch: async (eventPath: string, query: string) => ({
      results: await call('attendance.walkInCandidates', { eventPath, query }),
    }),
    /** Builds the payload from four named values, so no other key can ever be sent (P-59). */
    walkIn: (v: { eventPath: string; absentPersonId: string; walkInPersonId: string }) =>
      call('attendance.requestSubstitute', {
        eventPath: v.eventPath,
        absentPersonId: v.absentPersonId,
        walkInPersonId: v.walkInPersonId,
        attested: true,
      }),
    /** One server call per outcome (`present`, then `not_here`), each with the one reason. */
    confirmNotRun: async (input: {
      eventPath: string;
      answers: readonly { personId: string; answer: NotRunAnswer }[];
      reasonCode: ConfirmReason;
    }) => {
      for (const g of byOutcome(input.answers))
        await call('attendance.confirmNotRun', {
          eventPath: input.eventPath,
          personIds: g.personIds,
          outcome: g.outcome,
          reasonCode: input.reasonCode,
        });
      return { recorded: input.answers.length };
    },
  };
}
