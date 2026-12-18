import { S } from '../copy';
import type { IconName } from './Icon';
import type { View } from './views';

export interface RouteItem {
  readonly path: string;
  readonly label: string;
  readonly title: string;
  readonly icon: IconName;
}

const item = (path: string, label: string, title: string, icon: IconName): RouteItem => ({
  path,
  label,
  title,
  icon,
});

const A = S.admin.title;
/** The tabs of each view (T-69). The coordinator's People tab holds the roster, temporary proctors, uploads and exams. */
export const ADMIN_ROUTES: Readonly<Record<Exclude<View, 'worker'>, readonly RouteItem[]>> = {
  coordinator: [
    item('/admin/home', S.nav.home, A.home, 'bell'),
    item('/admin/requests', S.nav.requests, A.requests, 'check'),
    item('/admin/summary', S.nav.summary, A.summary, 'hours'),
    item('/admin/people', S.nav.people, A.people, 'access'),
    item('/admin/more', S.nav.more, A.more, 'more'),
  ],
  org: [
    item('/org/units', S.nav.units, A.units, 'exams'),
    item('/org/more', S.nav.more, A.more, 'more'),
  ],
  owner: [
    item('/owner/trial', S.nav.testers, A.testers, 'access'),
    item('/owner/more', S.nav.more, A.more, 'more'),
  ],
};

export const ADMIN_SUB_TITLES: Readonly<Record<string, string>> = {
  '/admin/uploads': A.uploads,
  '/admin/roster': A.roster,
  '/admin/temp': A.temp,
  '/admin/exams': A.exams,
};

export const NAV_LABEL: Readonly<Record<View, string>> = {
  worker: S.nav.label,
  coordinator: S.nav.adminLabel,
  org: S.nav.orgLabel,
  owner: S.nav.ownerLabel,
};
