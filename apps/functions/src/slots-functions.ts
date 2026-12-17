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
import { apiCallableCode } from './api-errors';

const options = { enforceAppCheck: true } as const;
const api = <T>(work: () => Promise<T>) => guardWith(apiCallableCode, work);
const bookingRuntimes = () => ({ identity: realRuntime(), booking: realBookingRuntime() });

/** Deployed names: slots-listOpen, slots-listMine, slots-claimAny (the web's `slots.claim`), and so on. */
export const slots = {
  listOpen: onCall(options, (req) =>
    api(() => slotsListOpen(req.auth?.rawToken, req.data, realApiRuntimes())),
  ),
  listMine: onCall(options, (req) =>
    api(() => slotsListMine(req.auth?.rawToken, req.data, realApiRuntimes())),
  ),
  claim: onCall(options, (req) =>
    api(() => slotsClaim(req.auth?.rawToken, req.data, bookingRuntimes())),
  ),
  claimAny: onCall(options, (req) =>
    api(() => slotsClaimWeb(req.auth?.rawToken, req.data, realApiRuntimes())),
  ),
  assignments: onCall(options, (req) =>
    api(() => eventAssignments(req.auth?.rawToken, req.data, bookingRuntimes())),
  ),
  hostSlots: onCall(options, (req) =>
    api(() => eventHostSlots(req.auth?.rawToken, req.data, bookingRuntimes())),
  ),
  drops: onCall(options, (req) =>
    api(() => unitDrops(req.auth?.rawToken, req.data, bookingRuntimes())),
  ),
  drop: onCall(options, (req) =>
    api(() => slotsDrop(req.auth?.rawToken, req.data, realApiRuntimes())),
  ),
  resolveMove: onCall(options, (req) =>
    api(() => slotsResolveMove(req.auth?.rawToken, req.data, realApiRuntimes())),
  ),
  hold: onCall(options, (req) =>
    api(() => slotsHold(req.auth?.rawToken, req.data, bookingRuntimes())),
  ),
};
