import type { BookingRuntime } from '../booking';

/** One secret key. `secret` is raw bytes (at least 32); it is never logged, stored or returned. */
export interface CodeKey {
  readonly id: string;
  readonly secret: Uint8Array;
}

/**
 * The keys Secret Manager holds. During a rotation `previous` is also given with the instant the
 * new key took over; codes made with it stay valid for one window plus the grace (70 seconds).
 */
export interface CodeKeys {
  readonly current: CodeKey;
  readonly previous?: CodeKey;
  readonly rotatedAt?: string;
}

/** Reads the keys from Secret Manager. The platform adapter implements it; tests use a fake. */
export interface CodeKeyPort {
  load(): Promise<CodeKeys>;
}

/** What every Attendance call needs: the transaction runtime (same as Booking's) and the keys. */
export interface AttendanceDeps {
  readonly runtime: BookingRuntime;
  readonly keys: CodeKeyPort;
}
