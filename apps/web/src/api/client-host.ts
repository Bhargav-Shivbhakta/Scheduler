import type { Input, CallableName, Output } from './types';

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
    hostSlots: (eventPath: string) => call('slots.hostSlots', { eventPath }),
    window: (eventPath: string) => call('attendance.window', { eventPath }),
    hostView: (eventPath: string) => call('attendance.hostView', { eventPath }),
    code: (eventPath: string, personId: string) => call('attendance.code', { eventPath, personId }),
    extend: (eventPath: string) => call('attendance.extend', { eventPath }),
    markPresent: (input: Input<'attendance.confirm'>) => call('attendance.confirm', input),
    undoMark: (checkinPath: string) => call('attendance.unconfirm', { checkinPath }),
    walkInSearch: (eventPath: string, query: string) =>
      call('attendance.walkInSearch', { eventPath, query }),
    /** Builds the payload from four named values, so no other key can ever be sent (P-59). */
    walkIn: (v: { eventPath: string; absentPersonId: string; walkInPersonId: string }) =>
      call('attendance.walkIn', {
        eventPath: v.eventPath,
        absentPersonId: v.absentPersonId,
        walkInPersonId: v.walkInPersonId,
        attested: true,
      }),
    confirmNotRun: (input: Input<'attendance.confirmNotRun'>) =>
      call('attendance.confirmNotRun', input),
  };
}
