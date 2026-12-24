import { onCall } from 'firebase-functions/v2/https';
import type { CallableOptions } from 'firebase-functions/v2/https';
import type { BookingRuntimes } from './booking-handlers';
import {
  overCapConfirm,
  overCapDecide,
  overCapRequest,
  overCapSwitch,
  overCapWithdraw,
} from './overcap-handlers';

/** The five over-20 callables of Booking (`get` and `list` are in `coord-overcap.ts`, T2-018), built with the shared options, error guard and runtimes of `index.ts`. */
export function overcapCallables(
  options: CallableOptions,
  booking: <T>(work: () => Promise<T>) => Promise<T>,
  runtimes: () => BookingRuntimes,
) {
  return {
    switch: onCall(options, (req) =>
      booking(() => overCapSwitch(req.auth?.rawToken, req.data, runtimes())),
    ),
    request: onCall(options, (req) =>
      booking(() => overCapRequest(req.auth?.rawToken, req.data, runtimes())),
    ),
    confirm: onCall(options, (req) =>
      booking(() => overCapConfirm(req.auth?.rawToken, req.data, runtimes())),
    ),
    withdraw: onCall(options, (req) =>
      booking(() => overCapWithdraw(req.auth?.rawToken, req.data, runtimes())),
    ),
    decide: onCall(options, (req) =>
      booking(() => overCapDecide(req.auth?.rawToken, req.data, runtimes())),
    ),
  };
}
