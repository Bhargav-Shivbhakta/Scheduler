import type { TermLimit } from './access-ceiling';
import type { Ctx } from './types';
import { makeWorld, seedWorld, type World } from './testing.fakes';

export const UNIT = 'orgs/orgA/units/u1';
export const admin: Ctx = { orgId: 'orgA', pid: 'pu1', oa: false, units: { u1: ['unit_admin'] } };

export async function codeOf(p: Promise<unknown>): Promise<string> {
  try {
    await p;
  } catch (e) {
    return (e as { code?: string }).code ?? 'UNTYPED';
  }
  return 'OK';
}

export async function errorOf(p: Promise<unknown>): Promise<{ code: string; message: string }> {
  try {
    await p;
  } catch (e) {
    const err = e as { code?: string; message: string };
    return { code: err.code ?? 'UNTYPED', message: err.message };
  }
  return { code: 'OK', message: '' };
}

/** The standard world, with a clock that can be set to any instant. */
export function accessWorld(): World {
  const w = makeWorld();
  seedWorld(w);
  return w;
}

/** Moves the fake clock to an absolute instant (ISO). */
export function setClock(w: World, iso: string): void {
  const now = w.tick(0) * 1000;
  w.tick(Date.parse(iso) - now);
}

export const ADD = {
  email: 'temp.one@a.test',
  startsOn: '2026-01-05',
  endsOn: '2026-03-01',
  gradingMinutesPerWeek: 600,
  hrHireConfirmed: true,
};

/** The term's last day for the add, extend and reopen tests (P-68). */
export const termAt = (end: string | null): TermLimit => ({
  termEndOn: () => Promise.resolve(end),
  termEndById: () => Promise.resolve(end),
});
export const TERM = termAt('2026-05-21');
