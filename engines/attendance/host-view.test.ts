import { describe, expect, it } from 'vitest';
import { hostConfirm } from './host-confirm';
import { readHostView } from './host-view';
import { readWindow } from './window-read';
import {
  EVENT_PATH,
  END,
  MIN,
  START,
  auditDocs,
  checkinOf,
  ctxOf,
  iso,
  makeWorld,
} from './testing.fakes';
import type { World } from './testing.fakes';

const view = (w: World, who = ctxOf('h1', 'host'), path = EVENT_PATH) =>
  readHostView(who, path, w.deps);
const codeOf = (p: Promise<unknown>) =>
  p.then(
    () => 'OK',
    (e: { code?: string }) => e.code ?? 'ERR',
  );
const checkin = (pid: string, over: Record<string, unknown>) => ({
  eventId: 'e1',
  personId: pid,
  unitId: 'u1',
  hostIds: ['h1'],
  status: 'present',
  method: 'code',
  at: iso(START + 2 * MIN),
  hostConfirmedAt: null,
  confirmedBy: null,
  reasonCode: null,
  firstCodeShownAt: null,
  contest: null,
  correction: null,
  updatedAt: iso(START),
  updatedBy: 'system',
  ...over,
});
const WIN = (over: Record<string, unknown> = {}) => ({
  eventId: 'e1',
  unitId: 'u1',
  opensAt: iso(START - 15 * MIN),
  closesAt: iso(START + 10 * MIN),
  extended: false,
  extendedAt: null,
  firstCodeShownAt: iso(START - 5 * MIN),
  firstHostConfirmAt: null,
  state: 'open',
  openNotified: true,
  hostIds: ['h1'],
  updatedAt: iso(START),
  updatedBy: 'system',
  ...over,
});
const WINDOW = 'orgs/o1/units/u1/checkinWindows/e1';

describe('hostView', () => {
  it('[R-API-057] answers exactly assignees, window and cancelled, with the exact assignee keys', async () => {
    const w = makeWorld();
    w.store.seed('orgs/o1/people/w1', { displayName: 'Ada Lovelace', email: 'ada@sdsu.edu' });
    const out = await view(w);
    expect(Object.keys(out).sort()).toEqual(['assignees', 'cancelled', 'window']);
    expect(out.assignees[0]).toEqual({
      personId: 'w1',
      displayName: 'Ada Lovelace',
      status: 'assigned',
    });
    expect(out.assignees[1]?.displayName).toBe('ISA w2');
    expect(JSON.stringify(out)).not.toContain('@');
    expect(Object.keys(out.window).sort()).toEqual(
      ['closesAt', 'confirmBy', 'extended', 'opensAt', 'state'].sort(),
    );
  });

  it('[R-API-057] another host, a missing exam, another unit, another org and an ISA all answer the same', async () => {
    const w = makeWorld();
    const msgs = new Set<string>();
    const cases: [ReturnType<typeof ctxOf>, string][] = [
      [ctxOf('h2', 'host'), EVENT_PATH],
      [ctxOf('h1', 'host'), 'orgs/o1/units/u1/events/nope'],
      [ctxOf('h1', 'host'), 'orgs/o1/units/u2/events/e1'],
      [ctxOf('h1', 'host'), 'orgs/o2/units/u1/events/e1'],
      [ctxOf('w1', 'worker'), EVENT_PATH],
    ];
    for (const [who, path] of cases) {
      const err = (await view(w, who, path).catch((e: unknown) => e)) as Error & { code: string };
      expect(err.code).toBe('NOT_AUTHORIZED');
      msgs.add(err.message);
    }
    expect([...msgs]).toEqual(["This exam isn't one of yours."]);
    expect(await codeOf(view(w, ctxOf('h1', 'host'), 'nonsense'))).toBe('INVALID_INPUT');
  });

  it('[R-API-059] every refusal is audited with no people; a read is audited as a disclosure', async () => {
    const w = makeWorld();
    await codeOf(view(w, ctxOf('h2', 'host')));
    await codeOf(view(w, ctxOf('h1', 'host'), 'orgs/o1/units/u1/events/nope'));
    const refusals = auditDocs(w.store).filter((a) => a['action'] === 'attendance.hostViewRefused');
    expect(refusals).toHaveLength(2);
    expect(refusals.every((a) => a['subjectIds'] === undefined)).toBe(true);
    w.store.seed('orgs/o1/people/w1', { displayName: 'Ada Lovelace' });
    await view(w);
    const reads = auditDocs(w.store).filter((a) => a['action'] === 'read');
    expect(reads).toHaveLength(1);
    const text = JSON.stringify(reads[0]);
    expect(text).toContain('exam_supervision');
    expect(text).toContain('school_official');
    expect(text).not.toContain('Ada');
  });

  it('[R-API-059] a trial org uses the trial labels', async () => {
    const w = makeWorld();
    w.store.seed('orgs/o1', { slug: 'a', status: 'active', kind: 'trial' });
    await view(w);
    const text = JSON.stringify(auditDocs(w.store).filter((a) => a['action'] === 'read'));
    expect(text).toContain('trial_participant');
    expect(text).toContain('trial_consent');
    expect(text).not.toContain('school_official');
  });

  it('[R-API-059] three polls in 15 minutes make one record, a later poll a new one', async () => {
    const w = makeWorld();
    for (let i = 0; i < 3; i += 1) {
      w.clock += 15_000;
      await view(w);
    }
    const count = () => auditDocs(w.store).filter((a) => a['action'] === 'read').length;
    expect(count()).toBe(1);
    expect(w.store.at('orgs/o1/units/u1/hostViews/e1_h1')?.['views']).toBe(3);
    w.clock += 15 * MIN;
    await view(w);
    expect(count()).toBe(2);
  });

  it('[R-API-058] statuses: checked in, afterStart only for the own code, walk-in waiting', async () => {
    const w = makeWorld(['w1', 'w2', 'w3']);
    w.clock = START + 3 * MIN;
    w.store.seed(checkinOf('w1'), checkin('w1', { late: true }));
    w.store.seed(checkinOf('w2'), checkin('w2', { method: 'host', late: null, confirmedBy: 'h9' }));
    w.store.seed(
      checkinOf('w3'),
      checkin('w3', { status: 'substitute_pending', method: null, at: iso(START) }),
    );
    const rows = (await view(w)).assignees;
    expect(rows[0]).toEqual({
      personId: 'w1',
      displayName: 'ISA w1',
      status: 'checked_in',
      at: iso(START + 2 * MIN),
      afterStart: true,
    });
    expect(rows[1]).toEqual({
      personId: 'w2',
      displayName: 'ISA w2',
      status: 'checked_in',
      at: iso(START + 2 * MIN),
    });
    expect(rows[2]?.status).toBe('substitute_pending');
    expect(rows[2]).not.toHaveProperty('at');
  });

  it('[R-API-058] after the window ends, before close-out: no_check_in only if check-in ran, else not_run', async () => {
    const w = makeWorld();
    w.clock = START + 11 * MIN;
    expect((await view(w)).assignees.map((a) => a.status)).toEqual(['not_run', 'not_run']);
    expect((await view(w)).window.state).toBe('closed');
    w.store.seed(WINDOW, WIN());
    expect((await view(w)).assignees.map((a) => a.status)).toEqual(['no_check_in', 'no_check_in']);
  });

  it("[R-API-058] the caller's own undoable mark shows its undo fields; a co-host never sees them", async () => {
    const w = makeWorld();
    w.store.seed(EVENT_PATH, { ...w.store.at(EVENT_PATH), hostIds: ['h1', 'h3'] });
    w.clock = START;
    await hostConfirm(ctxOf('h1', 'host'), EVENT_PATH, ['w1'], 'other', w.deps);
    w.clock += 3000;
    expect((await view(w)).assignees[0]).toMatchObject({
      status: 'checked_in',
      checkinPath: checkinOf('w1'),
      confirmedAt: iso(START),
    });
    const co = (await view(w, ctxOf('h3', 'host'))).assignees[0];
    expect(co).toMatchObject({ status: 'checked_in' });
    expect(co).not.toHaveProperty('checkinPath');
    expect(co).not.toHaveProperty('confirmedAt');
    w.clock += 10_000;
    expect((await view(w)).assignees[0]).not.toHaveProperty('checkinPath');
  });

  it('[R-API-058] a covered original shows covered; a walk-in shows as checked in', async () => {
    const w = makeWorld();
    w.clock = START + 20 * MIN;
    w.store.seed(`${EVENT_PATH}/slots/s1/private/assignment`, { assigneeId: 'wx' });
    w.store.seed('orgs/o1/units/u1/substitutions/e1_s1', {
      status: 'approved',
      absentPersonId: 'w1',
    });
    w.store.seed(checkinOf('w1'), checkin('w1', { status: 'substituted', method: null }));
    w.store.seed(checkinOf('wx'), checkin('wx', { method: 'substitute' }));
    const rows = (await view(w)).assignees;
    expect(rows.map((r) => [r.personId, r.status])).toEqual([
      ['w1', 'covered'],
      ['w2', 'no_check_in'].slice(0, 1).concat('not_run'),
      ['wx', 'checked_in'],
    ]);
  });

  it('[R-API-058] a cancelled exam shows nobody and writes a read entry with no subjects', async () => {
    const w = makeWorld();
    w.store.seed(EVENT_PATH, { ...w.store.at(EVENT_PATH), status: 'cancelled' });
    expect(await view(w)).toMatchObject({ assignees: [], cancelled: true });
    const entry = auditDocs(w.store).find((a) => a['action'] === 'attendance.hostViewed');
    expect(entry?.['subjectIds']).toBeUndefined();
  });

  it('[R-API-058] after the 21-day contest period the roster is closed (L19-16)', async () => {
    const w = makeWorld();
    w.clock = START + 10 * MIN + 21 * 86_400_000;
    expect(await view(w)).toMatchObject({ assignees: [], rosterClosed: true });
    w.clock -= 1;
    expect((await view(w)).assignees).toHaveLength(2);
  });

  it('[R-API-058] a host whose host role ended is refused on the next call', async () => {
    const w = makeWorld();
    const noRole = { orgId: 'o1', pid: 'h1', oa: false, units: { u1: ['worker'] } } as never;
    expect(await codeOf(view(w, noRole))).toBe('NOT_AUTHORIZED');
  });
});

describe('window changes', () => {
  it('[R-API-051] an assignee never gets firstCodeShownAt; the host gets it; confirmBy is end + 24 h', async () => {
    const w = makeWorld();
    w.clock = START;
    w.store.seed(WINDOW, WIN());
    const host = await readWindow(ctxOf('h1', 'host'), EVENT_PATH, w.deps);
    const isa = await readWindow(ctxOf('w1', 'worker'), EVENT_PATH, w.deps);
    expect(host.firstCodeShownAt).toBe(iso(START - 5 * MIN));
    expect(isa).not.toHaveProperty('firstCodeShownAt');
    expect(Object.keys(isa).sort()).toEqual(
      ['closesAt', 'confirmBy', 'extended', 'opensAt', 'serverNow', 'state'].sort(),
    );
    expect(host.confirmBy).toBe(iso(END + 24 * 60 * MIN));
  });

  it('[R-API-052] state at every boundary', async () => {
    const w = makeWorld();
    const at = async (ms: number) => {
      w.clock = ms;
      return (await readWindow(ctxOf('h1', 'host'), EVENT_PATH, w.deps)).state;
    };
    expect(await at(START - 15 * MIN - 1)).toBe('scheduled');
    expect(await at(START - 15 * MIN)).toBe('open');
    expect(await at(START + 10 * MIN - 1)).toBe('open');
    expect(await at(START + 10 * MIN)).toBe('closed');
  });

  it('[R-API-052] confirmBy is 24 real hours after the end on a DST day', async () => {
    const w = makeWorld();
    const start = Date.UTC(2027, 2, 13, 18, 0);
    const moved = {
      ...w.store.at(EVENT_PATH),
      startsAt: iso(start),
      endsAt: iso(start + 60 * MIN),
    };
    w.store.seed(EVENT_PATH, moved);
    w.clock = start;
    const out = await readWindow(ctxOf('h1', 'host'), EVENT_PATH, w.deps);
    expect(out.confirmBy).toBe('2027-03-14T19:00:00.000Z');
  });
});
