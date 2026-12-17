import { useEffect } from 'react';
import type { Api } from '../api/client';
import { toApiError } from '../api/errors';
import { logEvent } from '../log';

/** Gives the app the device's current push token. The real one wraps Firebase Messaging. */
export interface PushPort {
  /** The current token, or undefined when the device has none. Never logged, never stored. */
  token(): Promise<string | undefined>;
}

/** No token source: the device has no push token. The real one wraps Firebase Messaging (TODO(T2-012)). */
export const noPush: PushPort = { token: () => Promise.resolve(undefined) };

const allowed = (): boolean => 'Notification' in window && Notification.permission === 'granted';

/** Registers this device's current token. Used on every start and right after allowing push. */
export async function registerDevice(api: Api, push: PushPort): Promise<void> {
  if (!allowed()) return;
  try {
    const token = await push.token();
    if (token !== undefined) await api.registerDevice(token);
  } catch (e) {
    logEvent('DEVICE_REGISTER_FAILED', toApiError(e).code);
  }
}

/** When the app starts and the person is signed in with push allowed, register again (L10-9). */
export function useDeviceRegistration(api: Api, push: PushPort): void {
  useEffect(() => {
    void registerDevice(api, push);
  }, [api, push]);
}
