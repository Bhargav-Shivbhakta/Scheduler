import { trialPepper } from './trial-pepper';

declare const brand: unique symbol;

/**
 * Proof that a function's options carry `TRIAL_LINK_PEPPER`. Only `withOwnerPepper` can make one,
 * and it adds the secret to the options in the same step, so a function cannot read the pepper
 * without binding it (R-ACC-023, T-86).
 */
export interface PepperBound {
  readonly [brand]: 'bound';
  readonly bound: true;
}
/** A function that never grants a role says so by name; the pepper is then left out of its deps. */
export interface PepperUnbound {
  readonly [brand]: 'unbound';
  readonly bound: false;
}
export type Binding = PepperBound | PepperUnbound;

export const UNBOUND = { bound: false } as PepperUnbound;

/** The options for a function that can grant a role, with the secret added, and the proof. */
// @rule R-ACC-023
export function withOwnerPepper<T extends object>(
  options: T,
): { options: T & { secrets: (typeof trialPepper)[] }; bound: PepperBound } {
  const own = (options as { secrets?: (typeof trialPepper)[] }).secrets ?? [];
  const secrets = [...own, trialPepper];
  return { options: { ...options, secrets }, bound: { bound: true } as PepperBound };
}
