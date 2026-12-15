import { onCall } from 'firebase-functions/v2/https';
import { pingHandler } from './ping';

export const ping = onCall(() => pingHandler());
