import { expect } from '@playwright/test';
import { failNext } from './helpers';
import { H, inMock } from './host-helpers';
import { dismiss, leave, type HostGroup } from './host-screen-steps';

type Rec = Record<string, unknown>;

export const HOST_GROUPS_B: readonly HostGroup[] = [
  {
    params: '',
    screens: [
      {
        name: 'code screen',
        hash: '/host/checkin/h1',
        prepare: async (p) => void (await expect(p.locator('.sc-code__digits')).toBeVisible()),
      },
      {
        name: 'code expired',
        hash: '/host/checkin/h1',
        prepare: async (p) => {
          await expect(p.locator('.sc-code__digits')).toBeVisible();
          await failNext(p, 'attendance.code', 'NETWORK', 30);
          await p.clock.runFor(60_000 - ((await p.evaluate(() => Date.now())) % 60_000) + 14_000);
          await expect(p.getByText(H.code.expired)).toBeVisible();
        },
      },
      {
        name: 'code screen: everyone has checked in',
        hash: '/host/checkin/h1',
        prepare: async (p) => {
          await inMock(p, (m) =>
            ((m.host.events[0] as Rec)['assignees'] as Rec[]).forEach((a) =>
              Object.assign(a, {
                status: 'checked_in',
                method: 'code',
                at: new Date().toISOString(),
              }),
            ),
          );
          await p.clock.runFor(20_000);
          await expect(p.getByText(H.code.allIn)).toBeVisible();
        },
      },
      { name: 'my exams', hash: '/host/exams' },
      {
        name: 'post an exam',
        hash: '/host/exams',
        prepare: async (p) => {
          await p.getByRole('button', { name: 'Post an exam: CS 150' }).click();
          await expect(p.getByRole('dialog', { name: H.editor.titlePost })).toBeVisible();
        },
      },
      {
        name: 'change an exam',
        hash: '/host/exams',
        prepare: async (p) => {
          await leave(p, '/host/exams');
          await p.getByRole('button', { name: 'Change: Final, CS 150' }).click();
          await expect(p.getByRole('dialog', { name: H.editor.titleChange })).toBeVisible();
        },
      },
      {
        name: 'cancel an exam',
        hash: '/host/exams',
        prepare: async (p) => {
          await leave(p, '/host/exams');
          await p.getByRole('button', { name: 'Cancel exam: Final, CS 150' }).click();
          await expect(p.getByRole('dialog', { name: H.exams.cancel })).toBeVisible();
        },
      },
      { name: 'exam detail', hash: '/host/exams/h2' },
      { name: 'exam detail with nobody assigned', hash: '/host/exams/h4' },
      { name: "exam that is not the professor's", hash: '/host/exams/zzz' },
      { name: 'host more', hash: '/host/more' },
      { name: 'host notification settings', hash: '/host/prefs' },
    ],
  },
  {
    params: 'mockScenario=hostNotRun&mockScenario=hostCancelled&mockTrial=1&mockSkew=0',
    screens: [
      { name: 'trial: home with the not-run card', hash: '/host', prepare: dismiss },
      {
        name: 'trial: confirm attendance sheet',
        hash: '/host',
        prepare: async (p) => {
          await dismiss(p);
          await p.getByRole('button', { name: H.notRun.open }).click();
          await expect(p.getByRole('dialog', { name: H.notRun.title })).toBeVisible();
        },
      },
      {
        name: 'trial: post an exam with the trial note',
        hash: '/host/exams',
        prepare: async (p) => {
          await leave(p, '/host/exams');
          await p.getByRole('button', { name: 'Post an exam: CS 150' }).click();
          await expect(p.getByText(H.editor.prefilled)).toBeVisible();
        },
      },
      { name: 'trial: my exams with a cancelled exam', hash: '/host/exams' },
    ],
  },
  {
    params: 'mockScenario=hostEmpty',
    screens: [
      { name: 'home with no exams', hash: '/host' },
      { name: 'my exams with no exams posted', hash: '/host/exams' },
    ],
  },
  {
    params: 'mockScenario=hostNoOfferings',
    screens: [{ name: 'my exams with no classes', hash: '/host/exams' }],
  },
  {
    params: 'mockFail=events.listHosted:NETWORK:2',
    screens: [
      {
        name: 'home with an error and Try again',
        hash: '/host',
        prepare: async (p) =>
          void (await expect(p.getByRole('button', { name: H.state.retry })).toBeVisible()),
      },
    ],
  },
];
