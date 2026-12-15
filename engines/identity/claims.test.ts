import { describe, expect, it } from 'vitest';
import { compactClaims, flagsOf, MAX_CLAIMS_BYTES, rolesOf } from './claims';

const who = { orgId: 'orgA', pid: 'p1', oa: false };
const active = (unitId: string, roles: ('unit_admin' | 'host' | 'worker')[]) => ({
  unitId,
  data: { roles, active: true },
});
const size = (value: unknown) => new TextEncoder().encode(JSON.stringify(value)).length;

describe('compactClaims', () => {
  it('[R-SEC-008] carries orgId, pid, oa and a unit-to-role-flags map', () => {
    const claims = compactClaims({ ...who, oa: true }, [
      active('u1', ['unit_admin', 'host']),
      active('u2', ['worker']),
    ]);
    expect(claims).toEqual({ orgId: 'orgA', pid: 'p1', oa: true, u: { u1: 3, u2: 4 } });
  });
  it('[R-SEC-008] leaves inactive memberships out of the map', () => {
    const claims = compactClaims(who, [
      active('u1', ['worker']),
      { unitId: 'u2', data: { roles: ['host'], active: false } },
      { unitId: 'u3', data: { roles: [], active: true } },
    ]);
    expect(claims.u).toEqual({ u1: 4 });
  });
  it('[R-SEC-008] keeps the map at 15 memberships and drops it at 16', () => {
    const many = (n: number) => Array.from({ length: n }, (_, i) => active(`u${i}`, ['worker']));
    expect(compactClaims(who, many(15)).u).toBeDefined();
    const sixteen = compactClaims(who, many(16));
    expect(sixteen.u).toBeUndefined();
    expect(sixteen).toEqual({ orgId: 'orgA', pid: 'p1', oa: false });
  });
  it('[R-SEC-008] stays within 1000 bytes for 15 memberships with long IDs', () => {
    const id = 'x'.repeat(30);
    const list = Array.from({ length: 15 }, (_, i) => active(`${id}${i}`, ['worker']));
    expect(size(compactClaims(who, list))).toBeLessThanOrEqual(MAX_CLAIMS_BYTES);
  });
});

describe('compactClaims (2)', () => {
  it('[R-SEC-008] drops the unit map instead of failing when it would exceed 1000 bytes', () => {
    const id = 'y'.repeat(62);
    const list = Array.from({ length: 15 }, (_, i) => active(`${id}${i}`, ['worker']));
    const claims = compactClaims(who, list);
    expect(claims).toEqual({ orgId: 'orgA', pid: 'p1', oa: false });
    expect(size(claims)).toBeLessThanOrEqual(MAX_CLAIMS_BYTES);
  });
  it('[R-SEC-008] converts roles to flags and back', () => {
    expect(flagsOf(['unit_admin', 'host', 'worker'])).toBe(7);
    expect(rolesOf(5)).toEqual(['unit_admin', 'worker']);
    expect(rolesOf(0)).toEqual([]);
  });
});
