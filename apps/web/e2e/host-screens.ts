import { expect } from '@playwright/test';
import { H, inMock } from './host-helpers';
import { dismiss, mark, walk, type HostGroup } from './host-screen-steps';
import { HOST_GROUPS_B } from './host-screens-b';

export type { HostGroup, HostScreen } from './host-screen-steps';

type Rec = Record<string, unknown>;

export const HOST_GROUPS: readonly HostGroup[] = [
  {
    params: '',
    screens: [
      {
        name: 'host home with the check-in pop-up',
        hash: '/host',
        prepare: async (p) =>
          void (await expect(p.getByRole('dialog', { name: /Check-in is open/ })).toBeVisible()),
      },
      { name: 'host home with the pinned check-in card', hash: '/host', prepare: dismiss },
      { name: 'mark present sheet', hash: '/host', prepare: mark },
      {
        name: 'mark present undo bar',
        hash: '/host',
        prepare: async (p) => {
          await mark(p);
          await p.getByRole('dialog').getByLabel(H.mark.reasons.device_problem).check();
          await p.getByRole('dialog').getByRole('button', { name: H.mark.confirm }).click();
          await expect(
            p.getByRole('button', { name: 'Undo marking Ava Lee present' }),
          ).toBeVisible();
        },
      },
      { name: 'walk-in step 1', hash: '/host', prepare: (p) => walk(p, 1) },
      { name: 'walk-in step 2', hash: '/host', prepare: (p) => walk(p, 2) },
      { name: 'walk-in step 3 with the photo-ID check', hash: '/host', prepare: (p) => walk(p, 3) },
      {
        name: 'walk-in refused',
        hash: '/host',
        prepare: async (p) => {
          await walk(p, 3);
          await p
            .getByRole('dialog')
            .getByLabel(/^I saw their photo ID/)
            .check();
          await p
            .getByRole('dialog')
            .getByRole('button', { name: /is here instead of/ })
            .click();
          await expect(
            p.getByRole('alert').filter({ hasText: "The app can't record" }),
          ).toBeVisible();
          await p.waitForTimeout(600); // let the button's colour transition finish before axe measures it
        },
      },
      {
        name: 'check-in closed with people still to mark',
        hash: '/host',
        prepare: async (p) => {
          await dismiss(p);
          await inMock(p, (m) => {
            (m.host.events[0] as Rec)['extended'] = false;
            (m.host.events[0] as Rec)['firstHostConfirmAt'] = Date.now() - 20 * 60_000;
            (m.host.events[0] as Rec)['startsAt'] = Date.now() - 11 * 60_000;
            (m.host.events[0] as Rec)['endsAt'] = Date.now() + 100 * 60_000;
          });
          await p.clock.runFor(16_000);
          await expect(
            p.getByText(/^Check-in closed\. You can still mark people present until/),
          ).toBeVisible();
        },
      },
    ],
  },
  ...HOST_GROUPS_B,
];
