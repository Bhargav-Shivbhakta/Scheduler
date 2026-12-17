import { expect, it } from 'vitest';
import { readOrgQuiet, readPrefs, setOrgQuietHours, updatePrefs } from './prefs';
import { ORG, World } from './testing.ports.fakes';
import { DEFAULT_PREFS, DEFAULT_QUIET } from './types';

const ctx = { orgId: ORG, pid: 'pw1', oa: false, units: {} };
const good = {
  push: true,
  email: true,
  quietHours: { start: '21:00', end: '06:30' },
  mutedKinds: ['slots_open'],
  digest: 'off',
};
const PATH = `orgs/${ORG}/people/pw1/prefs/notifications`;
const code = async (p: Promise<unknown>) => {
  try {
    await p;
    return 'OK';
  } catch (e) {
    return (e as { code?: string }).code ?? String(e);
  }
};

it('[R-NOT-009] stores the person own channels, quiet hours, digest and muted kinds, and audits it', async () => {
  const w = new World();
  await w.run((tx) => updatePrefs(ctx, good as never, tx, w));
  expect(w.store.at(PATH)).toMatchObject({
    push: true,
    quietHours: { startMinute: 1260, endMinute: 390 },
    mutedKinds: ['slots_open'],
    digest: 'off',
  });
  const audit = w.store.paths(`orgs/${ORG}/audit/`);
  expect(audit).toHaveLength(1);
  const entry = w.store.at<{ action: string; after: object }>(audit[0] as string);
  expect(entry?.action).toBe('prefs.updated');
  expect(JSON.stringify(entry)).not.toMatch(/@|token/i);
});

it('[R-NOT-009] keeps null quiet hours and removes a repeated muted kind', async () => {
  const w = new World();
  const input = { ...good, quietHours: null, mutedKinds: ['slots_open', 'slots_open'] };
  const out = await w.run((tx) => updatePrefs(ctx, input as never, tx, w));
  expect(out.quietHours).toBeNull();
  expect(out.mutedKinds).toEqual(['slots_open']);
});

it('[R-NOT-023] refuses to mute an urgent alert or a required notice', async () => {
  const w = new World();
  for (const kind of [
    'unfilled_72',
    'slot_reopened',
    'allocation_changed',
    'removal_notice',
    'survey_due',
  ])
    expect(
      await code(w.run((tx) => updatePrefs(ctx, { ...good, mutedKinds: [kind] } as never, tx, w))),
    ).toBe('INVALID_INPUT');
  expect(w.store.at(PATH)).toBeUndefined();
});

const bad: [string, unknown][] = [
  ['not an object', 'x'],
  ['null', null],
  ['push not a boolean', { ...good, push: 'yes' }],
  ['email missing', { ...good, email: undefined }],
  ['bad digest', { ...good, digest: 'daily' }],
  ['muted not a list', { ...good, mutedKinds: 'slots_open' }],
  ['too many muted', { ...good, mutedKinds: Array(31).fill('slots_open') }],
  ['bad quiet hours', { ...good, quietHours: { start: '9pm', end: '06:00' } }],
];
it.each(bad)('refuses %s', async (_n, input) => {
  const w = new World();
  expect(await code(w.run((tx) => updatePrefs(ctx, input as never, tx, w)))).toBe('INVALID_INPUT');
});

it('refuses a caller without a valid organization or person', async () => {
  const w = new World();
  expect(await code(w.run((tx) => updatePrefs({ ...ctx, pid: 'a/b' }, good as never, tx, w)))).toBe(
    'INVALID_INPUT',
  );
  expect(await code(w.run((tx) => updatePrefs({ ...ctx, orgId: '' }, good as never, tx, w)))).toBe(
    'INVALID_INPUT',
  );
});

it('reads stored preferences and defaults only when none were ever saved', async () => {
  const w = new World();
  expect(await w.run((tx) => readPrefs(tx, ORG, 'pw1'))).toEqual(DEFAULT_PREFS);
  await w.run((tx) => updatePrefs(ctx, good as never, tx, w));
  expect((await w.run((tx) => readPrefs(tx, ORG, 'pw1'))).digest).toBe('off');
});

it('fails closed on a stored preference record that is not valid', async () => {
  const w = new World();
  const ok = { push: true, email: true, quietHours: null, mutedKinds: [], digest: 'weekly' };
  const bads = [
    { ...ok, push: 'x' },
    { ...ok, email: 1 },
    { ...ok, mutedKinds: ['nope'] },
    { ...ok, mutedKinds: 'x' },
    { ...ok, quietHours: { startMinute: 1.5, endMinute: 3 } },
    { ...ok, quietHours: { startMinute: 5, endMinute: 2000 } },
    { ...ok, quietHours: 'x' },
    { ...ok, digest: 'daily' },
  ];
  for (const b of bads) {
    w.store.seed(PATH, b);
    expect(await code(w.run((tx) => readPrefs(tx, ORG, 'pw1')))).toBe('RECORD_INVALID');
  }
});

it('uses the default 22:00 to 07:00 quiet hours until the organization sets its own', async () => {
  const w = new World();
  expect(await w.run((tx) => readOrgQuiet(tx, ORG))).toEqual(DEFAULT_QUIET);
  const admin = { ...ctx, pid: 'pa1', oa: true };
  await w.run((tx) => setOrgQuietHours(admin, { start: '23:00', end: '06:00' }, tx, w));
  expect(await w.run((tx) => readOrgQuiet(tx, ORG))).toEqual({ startMinute: 1380, endMinute: 360 });
});

it('lets only an organization admin set organization quiet hours', async () => {
  const w = new World();
  expect(
    await code(w.run((tx) => setOrgQuietHours(ctx, { start: '23:00', end: '06:00' }, tx, w))),
  ).toBe('NOT_AUTHORIZED');
  const admin = { ...ctx, pid: 'pa1', oa: true };
  expect(
    await code(w.run((tx) => setOrgQuietHours(admin, { start: '23:00', end: '23:00' }, tx, w))),
  ).toBe('INVALID_INPUT');
  expect(
    await code(
      w.run((tx) =>
        setOrgQuietHours({ ...admin, orgId: 'x/y' }, { start: '23:00', end: '06:00' }, tx, w),
      ),
    ),
  ).toBe('INVALID_INPUT');
});

it('fails closed on stored organization quiet hours that are not valid', async () => {
  const w = new World();
  w.store.seed(`orgs/${ORG}/notificationSettings/current`, {
    quiet: { startMinute: 'x', endMinute: 1 },
  });
  expect(await code(w.run((tx) => readOrgQuiet(tx, ORG)))).toBe('RECORD_INVALID');
});
