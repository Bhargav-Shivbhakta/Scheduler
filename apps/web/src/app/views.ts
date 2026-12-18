import type { Session } from '../auth/session';

/** Which set of screens a person is using: an ISA, a department coordinator, an org admin or the platform owner. */
export type View = 'worker' | 'coordinator' | 'org' | 'owner';

export const HOME: Readonly<Record<View, string>> = {
  worker: '/exams',
  coordinator: '/admin/home',
  org: '/org/units',
  owner: '/owner/trial',
};

const AREA: readonly (readonly [string, View])[] = [
  ['/admin', 'coordinator'],
  ['/org', 'org'],
  ['/owner', 'owner'],
];

/** The views this person may use, in the order they are offered. A session with no roles is an ISA. */
export function viewsOf(session: Session): readonly View[] {
  const roles = session.admin?.roles;
  if (roles === undefined) return ['worker'];
  const out: View[] = [];
  if (roles.includes('worker') || roles.includes('host')) out.push('worker');
  if (roles.includes('unit_admin')) out.push('coordinator');
  if (roles.includes('org_admin')) out.push('org');
  // The platform owner's screens manage trial testers: they exist only in a trial organization.
  if (roles.includes('platform_owner') && session.admin?.orgKind === 'trial') out.push('owner');
  return out.length === 0 ? ['worker'] : out;
}

/** The view a page belongs to, by its address. */
export function areaOf(path: string): View {
  const hit = AREA.find(([prefix]) => path === prefix || path.startsWith(`${prefix}/`));
  return hit?.[1] ?? 'worker';
}

/** Where a person lands, or goes back to, when the page is not one of theirs (R-UX-082). */
export function landing(session: Session, path: string): string | undefined {
  // A person with records only reaches their own records and nothing else.
  if (session.admin?.recordsOnly === true) return path === '/records' ? undefined : '/records';
  const views = viewsOf(session);
  const area = areaOf(path);
  const first = views[0] ?? 'worker';
  if (area === 'worker') return views.includes('worker') ? undefined : HOME[first];
  return undefined;
}

export const mayUse = (session: Session, view: View): boolean => viewsOf(session).includes(view);
