import { expect, it } from 'vitest';
import { ATTENDANCE_SLOTTED } from './render-attendance';
import { PERSONAL_BODY, PERSONAL_TITLE, render } from './render';
import { SLOTS, CONFIG, FACTS } from './testing.ports.fakes';
import { TEMPLATES, type TemplateKind } from './templates';
import type { OutboxDoc } from './types';

const doc = (
  kind: TemplateKind,
  data: object = { path: 'orgs/o/units/u/events/e1', outcome: 'present' },
): OutboxDoc => ({ kind, data, channels: TEMPLATES[kind].channels }) as unknown as OutboxDoc;
const kindsOf = (cls: string) =>
  (Object.keys(TEMPLATES) as TemplateKind[]).filter((k) => TEMPLATES[k].cls === cls);
const LINES = ['Allocated: 10', 'Scheduled: 4'];

it('[R-ALR-009] a staffing message names course, kind, day, time, room and how many are needed', () => {
  const r = render({ doc: doc('unfilled_72'), config: CONFIG, staffing: FACTS });
  const all = `${r.pushTitle} ${r.pushBody}`;
  for (const part of ['CS 160', 'final', 'Wed Mar 10', '10:00', 'GMCS 333', '2 still needed'])
    expect(all).toContain(part);
  expect(r.text).toContain(r.pushBody);
});

it('[R-ALR-009] every staffing template renders the same facts', () => {
  for (const kind of kindsOf('staffing')) {
    const r = render({ doc: doc(kind), config: CONFIG, staffing: FACTS });
    expect(`${r.pushTitle} ${r.pushBody}`, kind).toContain('GMCS 333');
  }
});

it('[R-NOT-017] a personal message has fixed push text and a content-free subject and first line', () => {
  for (const kind of kindsOf('personal')) {
    const r = render({
      doc: doc(kind),
      config: CONFIG,
      lines: LINES,
      slots: SLOTS,
      staffing: FACTS,
    });
    expect([r.pushTitle, r.pushBody, r.subject], kind).toEqual([
      PERSONAL_TITLE,
      PERSONAL_BODY,
      PERSONAL_TITLE,
    ]);
    expect(r.text.split('\n')[0]).toBe(PERSONAL_BODY);
    for (const hidden of [...LINES, 'CS 160', 'GMCS']) {
      expect(r.pushTitle + r.pushBody + r.subject).not.toContain(hidden);
    }
  }
});

it('[R-NOT-017] numbers of a personal message appear only below the first line of the email', () => {
  const r = render({
    doc: doc('allocation_changed', { unitId: 'u1', weekKey: '2027-W10' }),
    config: CONFIG,
    lines: LINES,
    slots: SLOTS,
  });
  expect(r.text).toContain('Allocated: 10\nScheduled: 4');
  expect(r.text.indexOf('Allocated')).toBeGreaterThan(r.text.indexOf('Open:'));
});

it('[R-NOT-017] a host or coordinator message is fixed text that ignores any facts', () => {
  for (const kind of kindsOf('coordinator')) {
    const r = render({
      doc: doc(kind),
      config: CONFIG,
      lines: LINES,
      slots: SLOTS,
      staffing: FACTS,
    });
    const all = `${r.pushTitle} ${r.pushBody} ${r.text}`;
    // The check-in notices of T2-016 name the course and event (Legal 6.1); no other fact leaks.
    const shown = ATTENDANCE_SLOTTED.has(kind) ? [] : ['CS 160'];
    for (const hidden of [...shown, 'GMCS', 'Allocated', 'Ada'])
      expect(all, kind).not.toContain(hidden);
    expect(all, kind).not.toMatch(/\bhours?\b|\bminutes?\b/i);
  }
});

it('says "1 slot reopened" to a host and names no worker (Legal N10-1)', () => {
  const r = render({ doc: doc('host_slot_reopened'), config: CONFIG });
  expect(r.pushTitle).toBe('1 slot reopened');
  expect(r.pushBody).toBe('1 slot reopened for your event.');
});

it('tells a coordinator about an over-20 request without a name or hours', () => {
  const r = render({ doc: doc('review_overcap', { unitId: 'u1' }), config: CONFIG });
  expect(r.pushTitle).toBe('You have an over-20 request to review');
});

it('[R-ALR-008] no template shows an address or a name', () => {
  for (const kind of Object.keys(TEMPLATES) as TemplateKind[]) {
    const r = render({
      doc: doc(kind),
      config: CONFIG,
      staffing: FACTS,
      lines: LINES,
      slots: SLOTS,
    });
    const all = JSON.stringify(r);
    expect(all, kind).not.toMatch(/@[a-z]/);
    expect(all, kind).not.toMatch(/mailto:|tel:/);
  }
});

it('adds a privacy link, a settings link and no promotion to every email (Legal N10-8)', () => {
  const r = render({ doc: doc('unfilled_72'), config: CONFIG, staffing: FACTS });
  expect(r.text).toContain(CONFIG.privacyUrl);
  expect(r.text).toContain(CONFIG.settingsUrl);
  expect(r.text).not.toMatch(/unsubscribe|offer|discount|sale/i);
});

it('links to the one action: the event for a message about it, the app otherwise', () => {
  const a = render({
    doc: doc('unfilled_72', { path: 'orgs/o/units/u/events/e1' }),
    config: CONFIG,
    staffing: FACTS,
  });
  expect(a.link).toBe('https://app.test/go?path=orgs%2Fo%2Funits%2Fu%2Fevents%2Fe1');
  expect(
    render({ doc: doc('removal_notice', { unitId: 'u1' }), config: CONFIG, slots: SLOTS }).link,
  ).toBe(CONFIG.baseUrl);
});

it('says what the weekly summary is not (Legal N10-9)', () => {
  const r = render({
    doc: doc('weekly_summary', { weekKey: '2027-W10' }),
    config: CONFIG,
    lines: LINES,
    slots: SLOTS,
  });
  expect(r.text).toContain('not your timesheet; other campus jobs are not included');
  expect(render({ doc: doc('weekly_summary', { weekKey: 'w' }), config: CONFIG }).text).toContain(
    'timesheet',
  );
});

it('refuses a staffing message without facts', () => {
  expect(() => render({ doc: doc('unfilled_72'), config: CONFIG })).toThrow('facts');
});
