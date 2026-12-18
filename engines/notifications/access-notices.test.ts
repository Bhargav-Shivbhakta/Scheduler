import { expect, it } from 'vitest';
import { enqueue } from './enqueue';
import { render, PERSONAL_BODY, PERSONAL_TITLE } from './render';
import { CONFIG, ORG, SLOTS, World } from './testing.ports.fakes';
import { TEMPLATES, type TemplateKind } from './templates';
import type { OutboxDoc } from './types';

const doc = (kind: string, data: Record<string, string | number>) =>
  ({ kind, recipientId: 'pa1', data }) as unknown as OutboxDoc;

const ACCESS_KINDS: readonly TemplateKind[] = [
  'access_welcome',
  'access_ending',
  'access_extended',
  'access_reopened',
  'access_endedEarly',
  'access_ended',
];

it('[R-NOT-050] the coordinator notice carries a count and the unit and names no worker', () => {
  const many = render({
    doc: doc('access_ending_admin', { unitId: 'u1', count: 3 }),
    config: CONFIG,
    slots: { ...SLOTS, n: '3' },
  });
  expect(many.text).toContain('3 accesses in Computer Science end in the next 7 days.');
  const one = render({
    doc: doc('access_ending_admin', { unitId: 'u1', count: 1 }),
    config: CONFIG,
    slots: SLOTS,
  });
  expect(one.text).toContain('1 access in Computer Science ends in the next 7 days.');
  expect(`${many.pushTitle} ${many.pushBody}`).not.toMatch(/\d|Computer Science/);
});

it('[R-NOT-050] every access notice is a required notice that a person cannot mute', () => {
  for (const kind of [...ACCESS_KINDS, 'access_ending_admin' as const]) {
    expect(TEMPLATES[kind], kind).toMatchObject({ required: true, mutable: false });
  }
  expect(TEMPLATES.access_ending_admin.audience).toBe('unit_admin');
  expect(TEMPLATES.access_ended.allowInactive).toBe(true);
});

it('[R-NOT-051] the worker notices keep push and subject content-free', () => {
  for (const kind of ACCESS_KINDS) {
    const r = render({ doc: doc(kind, { unitId: 'u1', count: 2 }), config: CONFIG, slots: SLOTS });
    expect([r.pushTitle, r.pushBody, r.subject], kind).toEqual([
      PERSONAL_TITLE,
      PERSONAL_BODY,
      PERSONAL_TITLE,
    ]);
  }
});

it('[R-NOT-050] a notice with a value missing fails closed and is never half filled', () => {
  const { n: _n, ...partial } = SLOTS;
  void _n;
  expect(() =>
    render({
      doc: doc('access_ending_admin', { unitId: 'u1', count: 3 }),
      config: CONFIG,
      slots: partial,
    }),
  ).toThrow(/value is missing/);
});

it('[R-NOT-050] the same notice for the same end date is queued once', async () => {
  const w = new World();
  const msg = {
    eventId: 'ending_u1_1',
    kind: 'access_ending',
    recipientId: 'pw1',
    unitId: 'u1',
    data: { unitId: 'u1' },
  };
  const first = await w.run((tx) => enqueue(tx, ORG, msg, w));
  const again = await w.run((tx) => enqueue(tx, ORG, msg, w));
  expect([first, again]).toEqual(['queued', 'exists']);
});
