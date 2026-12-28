import { expect, test, type Page } from '@playwright/test';
import { axeViolations, findLayoutProblems, smallTargets, VIEWPORTS } from './layout-checks';
import { S } from './helpers';

const TESTER = 'tester1@sdsu.edu';

type Step = readonly [name: string, run: (page: Page) => Promise<void>];

async function finish(page: Page, query: string, hash = '/exams'): Promise<void> {
  await page.goto(`/?mockTrial=1&mockLink=ok${query}#${hash}`);
  await page.getByLabel(S.signin.confirmEmail).fill(TESTER);
}

/** Each sign-in and trial screen, in the state a person can reach. */
const STEPS: readonly Step[] = [
  [
    'email entry',
    async (page) => {
      await page.goto('/?mockTrial=1');
      await expect(page.getByLabel(S.signin.emailLabel)).toBeVisible();
    },
  ],
  [
    'link sent with resend countdown',
    async (page) => {
      await page.goto('/?mockTrial=1');
      await page.getByLabel(S.signin.emailLabel).fill(TESTER);
      await page.getByRole('button', { name: S.signin.sendLink }).click();
      await expect(page.getByRole('heading', { name: S.signin.sentTitle })).toBeVisible();
    },
  ],
  [
    'wrong address error',
    async (page) => {
      await page.goto('/?mockTrial=1');
      await page.getByLabel(S.signin.emailLabel).fill('someone@gmail.com');
      await page.getByRole('button', { name: S.signin.sendLink }).click();
      await expect(page.getByText(S.signin.WRONG_ACCOUNT)).toBeVisible();
    },
  ],
  [
    'confirm your email',
    async (page) => {
      await finish(page, '');
      await expect(page.getByLabel(S.signin.confirmEmail)).toBeVisible();
    },
  ],
  [
    'expired or used link',
    async (page) => {
      await page.goto('/?mockTrial=1&mockLink=used#/exams');
      await page.getByLabel(S.signin.confirmEmail).fill(TESTER);
      await page.getByRole('button', { name: S.signin.finishButton }).click();
      await expect(page.getByText(S.signin.LINK_EXPIRED)).toBeVisible();
    },
  ],
  [
    'address mismatch',
    async (page) => {
      await page.goto('/?mockTrial=1&mockLink=ok#/exams');
      await page.getByLabel(S.signin.confirmEmail).fill('other@sdsu.edu');
      await page.getByRole('button', { name: S.signin.finishButton }).click();
      await expect(page.getByText(S.signin.ADDRESS_MISMATCH)).toBeVisible();
    },
  ],
  [
    'trial notice',
    async (page) => {
      await finish(page, '&mockScenario=trialnotice');
      await page.getByRole('button', { name: S.signin.finishButton }).click();
      await expect(page.getByRole('button', { name: S.trial.notice.agree })).toBeVisible();
    },
  ],
  [
    'phone code at sign-in',
    async (page) => {
      await finish(page, '&mockPhone=1');
      await page.getByRole('button', { name: S.signin.finishButton }).click();
      await expect(page.getByRole('button', { name: S.signin.phoneSend })).toBeVisible();
    },
  ],
  [
    'set up your phone code',
    async (page) => {
      await finish(page, '&mockScenario=trialphone');
      await page.getByRole('button', { name: S.signin.finishButton }).click();
      await expect(page.getByLabel(S.phone.number)).toBeVisible();
    },
  ],
  [
    'owner tester admin',
    async (page) => {
      await finish(page, '', '/owner/trial');
      await page.getByRole('button', { name: S.signin.finishButton }).click();
      await expect(page.getByRole('heading', { name: S.trial.owner.addTitle })).toBeVisible();
    },
  ],
];

for (const vp of VIEWPORTS) {
  test(`[R-A11Y-001][R-UX-027] the trial sign-in and notice screens have no axe violations, overflow or small targets at ${vp.name}`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: vp.width, height: vp.height });
    for (const [name, run] of STEPS) {
      await run(page);
      expect(await axeViolations(page), `${name} axe`).toEqual([]);
      expect(await findLayoutProblems(page), `${name} layout`).toEqual([]);
      expect(await smallTargets(page, 44), `${name} targets`).toEqual([]);
    }
  });
}
