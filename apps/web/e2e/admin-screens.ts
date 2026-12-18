import { expect, type Page } from '@playwright/test';
import { A, openAs, type Role } from './admin-helpers';
import { goTo } from './helpers';

export interface AdminCase {
  readonly name: string;
  readonly hash: string;
  readonly prepare?: (page: Page) => Promise<void>;
}

export interface AdminGroup {
  readonly name: string;
  readonly role: Role;
  readonly kind: 'live' | 'demo' | 'trial';
  readonly extra: string;
  readonly start: string;
  readonly cases: readonly AdminCase[];
}

const dialog = (name: string | RegExp) => (page: Page) =>
  expect(page.getByRole('dialog', { name })).toBeVisible();

const file = { name: 'generated-roster.csv', mimeType: 'text/csv', buffer: Buffer.from('a\n') };

const openRequest = (who: string) => async (page: Page) => {
  await page.getByRole('button', { name: `${A.overcap.open}: ${who}` }).click();
  await dialog(A.overcap.sheetTitle)(page);
};

async function roster(page: Page): Promise<void> {
  await page.getByRole('radio', { name: A.import.kinds.roster }).check();
  await page.getByLabel(A.import.choose).setInputFiles(file);
  await page.getByRole('button', { name: A.import.start }).click();
  await expect(page.getByRole('heading', { name: A.import.issuesTitle })).toBeVisible();
}

const COORDINATOR: readonly AdminCase[] = [
  { name: 'needs attention', hash: '/admin/home' },
  { name: 'requests', hash: '/admin/requests' },
  { name: 'decide a request', hash: '/admin/requests', prepare: openRequest('Avery Quinn') },
  {
    name: 'request that does not fit',
    hash: '/admin/requests',
    prepare: openRequest('Blake Rowan'),
  },
  { name: 'own request', hash: '/admin/requests', prepare: openRequest('Casey Lark') },
  { name: 'weekly summary', hash: '/admin/summary' },
  {
    name: 'download CSV',
    hash: '/admin/summary',
    prepare: async (page) => {
      await page.getByRole('button', { name: A.summary.csv }).click();
      await dialog(A.csv.title)(page);
    },
  },
  { name: 'people', hash: '/admin/people' },
  { name: 'roster', hash: '/admin/roster' },
  { name: 'temporary proctors', hash: '/admin/temp' },
  {
    name: 'add a temporary ISA',
    hash: '/admin/temp',
    prepare: async (page) => {
      await page.getByRole('button', { name: A.temp.add, exact: true }).click();
      await dialog(A.temp.add)(page);
    },
  },
  {
    name: 'extend access',
    hash: '/admin/temp',
    prepare: async (page) => {
      await page.getByRole('button', { name: `${A.temp.extend}: Indy Moss` }).click();
      await dialog(/Extend: Indy Moss/)(page);
    },
  },
  { name: 'uploads', hash: '/admin/uploads' },
  { name: 'upload review', hash: '/admin/uploads', prepare: roster },
  { name: 'exams of the unit', hash: '/admin/exams' },
  { name: 'more', hash: '/admin/more' },
];

export const GROUPS: readonly AdminGroup[] = [
  {
    name: 'department admin',
    role: 'coordinator',
    kind: 'live',
    extra: '',
    start: '/admin/home',
    cases: COORDINATOR,
  },
  {
    name: 'department admin in a trial',
    role: 'coordinator',
    kind: 'trial',
    extra: '',
    start: '/admin/summary',
    cases: [
      { name: 'trial summary', hash: '/admin/summary' },
      { name: 'trial requests', hash: '/admin/requests' },
      { name: 'trial temporary proctors', hash: '/admin/temp' },
      { name: 'trial uploads', hash: '/admin/uploads' },
    ],
  },
  {
    name: 'organization admin',
    role: 'orgadmin',
    kind: 'live',
    extra: '',
    start: '/org/units',
    cases: [
      { name: 'unit totals', hash: '/org/units' },
      { name: 'org more', hash: '/org/more' },
    ],
  },
  {
    name: 'platform owner',
    role: 'owner',
    kind: 'trial',
    extra: '',
    start: '/owner/trial',
    cases: [
      { name: 'testers', hash: '/owner/trial' },
      {
        name: 'invite a tester',
        hash: '/owner/trial',
        prepare: async (page) => {
          await page.getByRole('button', { name: A.testers.invite, exact: true }).click();
          await dialog(A.testers.invite)(page);
        },
      },
      {
        name: 'tester roles',
        hash: '/owner/trial',
        prepare: async (page) => {
          await page
            .getByRole('button', { name: `${A.testers.grant}: tester.one@example.edu` })
            .click();
          await dialog('tester.one@example.edu')(page);
        },
      },
    ],
  },
];

/** Shows one case. Sheets from an earlier case close by leaving the screen first. */
export async function showCase(page: Page, g: AdminGroup, c: AdminCase): Promise<void> {
  await goTo(page, g.start.replace(/\/[^/]+$/, '/more'));
  await goTo(page, c.hash);
  await expect(page.locator('h1')).toBeVisible();
  await expect(page.getByText('Loading', { exact: true })).toHaveCount(0);
  await c.prepare?.(page);
}

export const openGroup = (page: Page, g: AdminGroup) =>
  openAs(page, g.role, g.start, g.extra, g.kind);
