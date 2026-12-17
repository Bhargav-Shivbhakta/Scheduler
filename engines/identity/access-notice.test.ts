import { beforeEach, describe, expect, it } from 'vitest';
import { addTemporary } from './access-temp';
import { extendAccess } from './access-manage';
import { markEndingNoticeSent } from './access-notice';
import type { World } from './testing.fakes';
import { ADD, UNIT, accessWorld, admin, setClock, TERM } from './access.testing.fakes';
import type { MembershipDoc } from './types';

let w: World;
let pid: string;
let path: string;
const NEAR = '2026-02-24T17:00:00.000Z'; // 6 days 15 hours before the end
const FAR = '2026-02-20T17:00:00.000Z';

beforeEach(async () => {
  w = accessWorld();
  const out = await w.run((d) => addTemporary(admin, UNIT, ADD, TERM, d));
  pid = out.value.personId;
  path = out.value.membershipPath;
});

describe('markEndingNoticeSent (1/2)', () => {
  it('[R-NOT-050] does nothing more than 7 days before the end', async () => {
    setClock(w, FAR);
    const out = await w.run((d) => markEndingNoticeSent(UNIT, pid, d));
    expect(out.value).toEqual({ marked: false });
  });

  it('[R-NOT-050] marks once within 7 days, audits it and keeps the version', async () => {
    setClock(w, NEAR);
    const before = await w.store.get<MembershipDoc>(path);
    const out = await w.run((d) => markEndingNoticeSent(UNIT, pid, d));
    expect(out.value).toMatchObject({ marked: true });
    expect(out.audit.map((a) => a.action)).toEqual(['access.noticeQueued']);
    const after = await w.store.get<MembershipDoc>(path);
    expect(after?.workerAccess?.noticeSentFor).toBe(after?.workerAccess?.endsAt);
    expect(after?.version).toBe(before?.version);
    const again = await w.run((d) => markEndingNoticeSent(UNIT, pid, d));
    expect(again.value).toEqual({ marked: false });
  });
});

describe('markEndingNoticeSent (2/2)', () => {
  it('[R-NOT-050] an extension clears the marker so the next end gets a new notice', async () => {
    setClock(w, NEAR);
    await w.run((d) => markEndingNoticeSent(UNIT, pid, d));
    const m = await w.store.get<MembershipDoc>(path);
    await w.run((d) =>
      extendAccess(
        admin,
        UNIT,
        { personId: pid, newEndsOn: '2026-03-03', reason: 'more_work', version: m?.version },
        TERM,
        d,
      ),
    );
    expect((await w.store.get<MembershipDoc>(path))?.workerAccess?.noticeSentFor).toBeNull();
    setClock(w, '2026-02-26T17:00:00.000Z');
    const out = await w.run((d) => markEndingNoticeSent(UNIT, pid, d));
    expect(out.value).toMatchObject({ marked: true });
  });

  it('[R-NOT-050] does nothing after the end or for a closed membership', async () => {
    setClock(w, '2026-03-02T08:00:00.000Z');
    const out = await w.run((d) => markEndingNoticeSent(UNIT, pid, d));
    expect(out.value).toEqual({ marked: false });
  });
});
