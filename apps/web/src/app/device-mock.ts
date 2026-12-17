import type { PushPort } from './device';

/** Stands in for Firebase Messaging in the mock wiring only (TODO(T2-012) with the devices callable). */
export const mockPush: PushPort = { token: () => Promise.resolve('mock-fcm-token-000000000000') };
