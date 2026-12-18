import { onCall } from 'firebase-functions/v2/https';
import { apiCallableCode } from './api-errors';
import { realApiRuntimes } from './api-wiring';
import { coordOvercapGet, coordOvercapList } from './coord-overcap';
import { eventsListUnit } from './coord-events';
import { importsGet } from './coord-imports';
import { membersList } from './coord-members';
import { sessionMe } from './coord-session';
import { guardWith } from './guard-with';

const options = { enforceAppCheck: true } as const;
const api = <T>(name: string, work: () => Promise<T>) => guardWith(apiCallableCode, work, name);

type Handler = (
  token: unknown,
  data: unknown,
  rt: ReturnType<typeof realApiRuntimes>,
) => Promise<unknown>;
export const read = (name: string, handler: Handler) =>
  onCall(options, (req) =>
    api(name, () => handler(req.auth?.rawToken, req.data, realApiRuntimes())),
  );

/** Deployed names: session-me, members-list (T2-018). */
export const session = { me: read('session-me', sessionMe) };
export const members = { list: read('members-list', membersList) };

/** Deployed names added to existing groups: events-listUnit, imports-get, overcap-get, overcap-list. */
export const coordReads = {
  eventsListUnit: read('events-listUnit', eventsListUnit),
  importsGet: read('imports-get', importsGet),
  overcapGet: read('overcap-get', coordOvercapGet),
  overcapList: read('overcap-list', coordOvercapList),
};
