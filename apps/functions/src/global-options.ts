import { setGlobalOptions } from 'firebase-functions/v2';
import { trialPepper } from './trial-pepper';

/**
 * Every function can bind the pepper, because every role grant checks the owner's address list
 * (P-67, R-ACC-023). This module is the first import of `index.ts`, so it runs before any function
 * is defined.
 */
setGlobalOptions({ secrets: [trialPepper] });
