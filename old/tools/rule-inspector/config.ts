import type { TestKind } from './types';

/** Manual verification files older than this date do not count as evidence (current phase). */
export const PHASE_START = '2026-12-15';

const BEHAVIOUR: readonly TestKind[] = ['integration', 'rules-test', 'e2e'];

/** Test kinds that prove a critical rule, per area (docs/rules/README.md, Inspector rule 4). */
export function acceptedKinds(area: string): readonly TestKind[] {
  if (area === 'UX' || area === 'A11Y') return ['e2e', 'a11y', 'lint'];
  if (area === 'CODE') return ['lint', 'integration'];
  if (area === 'DOC') return ['lint'];
  return BEHAVIOUR;
}

/** `ci-check` in verify_by means a CI lint or script, so it maps to the lint kind. */
export function normalizeKind(kind: string): string {
  return kind === 'ci-check' ? 'lint' : kind;
}
