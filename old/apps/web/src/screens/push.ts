import { useState } from 'react';

export type PushState = 'unsupported' | 'default' | 'granted' | 'denied';

const read = (): PushState => {
  if (!('Notification' in window)) return 'unsupported';
  return Notification.permission;
};

/** Notification permission is asked only inside `ask`, which a screen calls from a tap. */
export function usePush(): { state: PushState; ask: () => Promise<PushState | undefined> } {
  const [state, setState] = useState<PushState>(read);
  const ask = async () => {
    if (!('Notification' in window)) return undefined;
    const next = await Notification.requestPermission();
    setState(next);
    return next;
  };
  return { state, ask };
}
