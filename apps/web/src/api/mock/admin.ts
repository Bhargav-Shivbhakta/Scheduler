import { ApiError } from '../errors';
import type { CallableName } from '../types';
import * as imp from './admin-import';
import * as over from './admin-over';
import * as people from './admin-people';
import * as session from './admin-session';
import * as sum from './admin-summary';
import * as trial from './admin-trial';
import type { MockState } from './state';

type Handlers = Partial<Record<CallableName, (input: never) => unknown>>;

/** The coordinator and admin callables: every contract of T3-003, with every error code (R-UX-081). */
function raw(state: MockState, clock: () => number): Handlers {
  const tz = 'America/Los_Angeles';
  return {
    'session.me': (i: never) => session.me(state, i),
    'overcap.list': (i: never) => over.list(state, i, clock()),
    'overcap.get': (i: never) => over.get(state, i, clock()),
    'overcap.decide': (i: never) => over.decide(state, i, clock()),
    'reports.weeklySummary': (i: never) => sum.weekly(state, i, clock(), tz),
    'reports.weeklySummaryCsv': (i: never) => sum.csv(state, i, clock(), tz),
    'reports.hours': (i: never) => sum.unitTotals(state, i, clock()),
    'health.attention': (i: never) => people.attentionList(state, i),
    'walkIns.list': (i: never) => people.walkInList(state, i),
    'attendance.decideSubstitution': (i: never) => people.walkInDecide(state, i, clock()),
    'members.list': (i: never) => people.membersList(state, i),
    'access.addTemporary': (i: never) => people.addTemporary(state, i, clock()),
    'access.extend': (i: never) => people.extend(state, i, clock()),
    'access.endEarly': (i: never) => people.endEarly(state, i, clock()),
    'events.listUnit': (i: never) => people.eventsListUnit(state, i),
    'imports.uploadUrl': (i: never) => imp.uploadUrl(state, i),
    'imports.start': (i: never) => imp.start(state, i, clock()),
    'imports.get': (i: never) => imp.get(state, i),
    'imports.issues': (i: never) => imp.issues(state, i),
    'imports.fix': (i: never) => imp.fix(state, i),
    'imports.previewHosts': (i: never) => imp.previewHosts(state, i),
    'imports.previewRemovals': (i: never) => imp.previewRemovals(state, i),
    'imports.commit': (i: never) => imp.commit(state, i),
    'imports.reinstate': (i: never) => imp.reinstate(state, i),
    'trialAdmin.list': () => trial.list(state),
    'trialAdmin.add': (i: never) => trial.add(state, i, clock()),
    'trialAdmin.setGateDate': (i: never) => trial.setGateDate(state, i, clock()),
    'trialAdmin.setRoles': (i: never) => trial.setRoles(state, i),
    'trialAdmin.remove': (i: never) => trial.remove(state, i),
  };
}

/** Malformed input is INVALID_INPUT, as the real callables answer, never a crash. */
export function adminHandlers(state: MockState, clock: () => number): Handlers {
  const out: Handlers = {};
  for (const [name, fn] of Object.entries(raw(state, clock))) {
    out[name as CallableName] = (input: never) => {
      try {
        return fn(input);
      } catch (e) {
        if (e instanceof ApiError) throw e;
        throw new ApiError('INVALID_INPUT');
      }
    };
  }
  return out;
}
