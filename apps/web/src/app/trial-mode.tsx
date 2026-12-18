import { createContext, useContext } from 'react';

/** True while the app is the trial: its sign-in is the email link, or the org is a trial org. */
const TrialModeContext = createContext(false);
export const TrialMode = TrialModeContext.Provider;
export const useTrialMode = (): boolean => useContext(TrialModeContext);
