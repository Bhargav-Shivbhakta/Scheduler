import { describe, expect, it } from 'vitest';
import {
  BASIS_FOR_KIND,
  DISCLOSURE_BASES,
  DISCLOSURE_PURPOSES,
  RECIPIENT_KINDS,
  recordRead,
} from './index';
import { codeOf, disclosureOf, makeHarness, unitAdmin } from './testing.fakes';

const target = 'orgs/orgA/units/u1/events/e1/private/assignment';
const contractor = {
  recipientKind: 'contractor',
  basis: 'contractor_school_official',
  supportGrantId: 'grant1',
};
const self = { recipientKind: 'self', basis: 'own_record', recipient: 'pw1', subjectIds: ['pw1'] };

async function tryRead(extra: Record<string, unknown>): Promise<string> {
  const h = makeHarness();
  const pid = (extra.recipient as string | undefined) ?? 'pu1';
  const ctx = { ...unitAdmin, pid };
  return codeOf(recordRead(h.tx, ctx, target, disclosureOf(extra), h.deps));
}

describe('recipient kinds and bases', () => {
  it('[R-PRV-027] release 1 has only school_official, self, contractor and trial_participant, and no external basis', () => {
    expect([...RECIPIENT_KINDS]).toEqual([
      'school_official',
      'self',
      'contractor',
      'trial_participant',
    ]);
    expect([...DISCLOSURE_BASES]).toEqual([
      'legitimate_educational_interest',
      'own_record',
      'contractor_school_official',
      'trial_consent',
    ]);
    expect(BASIS_FOR_KIND).toEqual({
      school_official: 'legitimate_educational_interest',
      self: 'own_record',
      contractor: 'contractor_school_official',
      trial_participant: 'trial_consent',
    });
    for (const old of ['external', 'consent', 'legal_process', 'health_safety_emergency']) {
      expect([...RECIPIENT_KINDS, ...DISCLOSURE_BASES]).not.toContain(old);
    }
  });

  it('[R-PRV-027] accepts school official and self with their own basis', async () => {
    expect(await tryRead({})).toBe('OK');
    expect(await tryRead(self)).toBe('OK');
  });
});

describe('trial labels (T2-019, L19-2)', () => {
  const trial = {
    recipientKind: 'trial_participant',
    basis: 'trial_consent',
    purpose: 'exam_supervision',
  };
  it('[R-PRV-027] accepts the trial pair and the exam_supervision purpose', async () => {
    expect(await tryRead(trial)).toBe('OK');
    expect(await tryRead({ purpose: 'exam_supervision' })).toBe('OK');
    expect([...DISCLOSURE_PURPOSES]).toContain('exam_supervision');
  });
  it.each([
    [
      'trial participant with the school-official basis',
      { ...trial, basis: 'legitimate_educational_interest' },
    ],
    ['school official with the trial basis', { basis: 'trial_consent' }],
  ])('[R-PRV-027] refuses %s', async (_n, extra) => {
    expect(await tryRead(extra)).toBe('INVALID_INPUT');
  });
});

describe('recipient kinds: wrong bases and grants', () => {
  it.each([
    ['external recipient kind', { recipientKind: 'external' }],
    ['school official with the self basis', { basis: 'own_record' }],
    ['school official with the contractor basis', { basis: 'contractor_school_official' }],
    ['self with the school-official basis', { ...self, basis: 'legitimate_educational_interest' }],
    [
      'contractor with the school-official basis',
      { ...contractor, basis: 'legitimate_educational_interest' },
    ],
    ['an old external basis', { basis: 'consent' }],
  ])('[R-PRV-027] refuses %s', async (_name, extra) => {
    expect(await tryRead(extra)).toBe('INVALID_INPUT');
  });

  it.each([
    ['contractor without a support grant', { ...contractor, supportGrantId: undefined }],
    ['contractor with a bad support grant', { ...contractor, supportGrantId: 'a/b' }],
    ['school official with a support grant', { supportGrantId: 'grant1' }],
    ['self with a support grant', { ...self, supportGrantId: 'grant1' }],
  ])('[R-PRV-027] refuses %s', async (_name, extra) => {
    expect(await tryRead(extra)).toBe('INVALID_INPUT');
  });
});

describe('recipient kinds: subjects and storage', () => {
  it('[R-PRV-027] a person viewing their own records may name only themselves', async () => {
    expect(await tryRead({ ...self, subjectIds: ['pw1', 'pw2'] })).toBe('INVALID_INPUT');
    expect(await tryRead({ ...self, subjectIds: ['pw2'] })).toBe('INVALID_INPUT');
  });

  it('[R-PRV-027] refuses a well-formed contractor disclosure until support access exists', async () => {
    const h = makeHarness();
    const run = recordRead(h.tx, unitAdmin, target, disclosureOf(contractor), h.deps);
    expect(await codeOf(run)).toBe('NOT_SUPPORTED_YET');
    h.tx.commit();
    expect(h.tx.docs.size).toBe(0);
  });

  it('every purpose code is a fixed value', () => {
    expect([...DISCLOSURE_PURPOSES]).toEqual([
      'list',
      'inspection',
      'export',
      'support',
      'review',
      'timesheet_review',
      'exam_supervision',
    ]);
  });
});
