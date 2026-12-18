import { onCall } from 'firebase-functions/v2/https';
import { guardWith } from './guard-with';
import {
  eventAssignments,
  eventHostSlots,
  slotsClaim,
  slotsHold,
  unitDrops,
} from './booking-handlers';
import { realApiRuntimes } from './api-wiring';
import { realBookingRuntime } from './booking-wiring';
import { slotsClaim as slotsClaimWeb, slotsDrop, slotsResolveMove } from './api-claim';
import { slotsListOpen } from './api-slots-open';
import { slotsListMine } from './api-slots-mine';
import { realRuntime } from './wiring';
import { UNBOUND } from './pepper-bound';
import { apiCallableCode } from './api-errors';

const options = { enforceAppCheck: true } as const;
const api = <T>(name: string, work: () => Promise<T>) => guardWith(apiCallableCode, work, name);
const bookingRuntimes = () => ({ identity: realRuntime(UNBOUND), booking: realBookingRuntime() });

/** Deployed names: slots-listOpen, slots-listMine, slots-claimAny (the web's `slots.claim`), and so on. */
export const slots = {
  listOpen: onCall(options, (req) =>
    api('slots-listOpen', () => slotsListOpen(req.auth?.rawToken, req.data, realApiRuntimes())),
  ),
  listMine: onCall(options, (req) =>
    api('slots-listMine', () => slotsListMine(req.auth?.rawToken, req.data, realApiRuntimes())),
  ),
  claim: onCall(options, (req) =>
    api('slots-claim', () => slotsClaim(req.auth?.rawToken, req.data, bookingRuntimes())),
  ),
  claimAny: onCall(options, (req) =>
    api('slots-claimAny', () => slotsClaimWeb(req.auth?.rawToken, req.data, realApiRuntimes())),
  ),
  assignments: onCall(options, (req) =>
    api('slots-assignments', () =>
      eventAssignments(req.auth?.rawToken, req.data, bookingRuntimes()),
    ),
  ),
  hostSlots: onCall(options, (req) =>
    api('slots-hostSlots', () => eventHostSlots(req.auth?.rawToken, req.data, bookingRuntimes())),
  ),
  drops: onCall(options, (req) =>
    api('slots-drops', () => unitDrops(req.auth?.rawToken, req.data, bookingRuntimes())),
  ),
  drop: onCall(options, (req) =>
    api('slots-drop', () => slotsDrop(req.auth?.rawToken, req.data, realApiRuntimes())),
  ),
  resolveMove: onCall(options, (req) =>
    api('slots-resolveMove', () =>
      slotsResolveMove(req.auth?.rawToken, req.data, realApiRuntimes()),
    ),
  ),
  hold: onCall(options, (req) =>
    api('slots-hold', () => slotsHold(req.auth?.rawToken, req.data, bookingRuntimes())),
  ),
};
