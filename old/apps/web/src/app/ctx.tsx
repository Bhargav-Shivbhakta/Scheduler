import { createContext, useContext } from 'react';
import type { Api } from '../api/client';
import type { Session } from '../auth/session';
import type { PushPort } from './device';

export interface AppContextValue {
  readonly api: Api;
  readonly session: Session;
  readonly now: () => number;
  readonly push: PushPort;
  readonly mode: 'light' | 'dark';
  readonly setMode: (mode: 'light' | 'dark') => void;
  readonly signOut: () => void;
}

export const AppContext = createContext<AppContextValue | null>(null);

export function useApp(): AppContextValue {
  const value = useContext(AppContext);
  if (value === null) throw new Error('useApp must be used inside the app shell');
  return value;
}
