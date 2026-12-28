import { createContext, useContext, type ReactNode } from 'react';

/** What the organization's own configuration says, available before anyone signs in (T-57). */
export interface OrgConfig {
  readonly universityName: string;
}

const OrgContext = createContext<OrgConfig>({ universityName: '' });

export const OrgProvider = (props: { readonly org: OrgConfig; readonly children: ReactNode }) => (
  <OrgContext.Provider value={props.org}>{props.children}</OrgContext.Provider>
);

export const useOrg = (): OrgConfig => useContext(OrgContext);
