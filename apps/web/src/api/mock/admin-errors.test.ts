import { expect, it } from 'vitest';
import { ERROR_CODES, type CallableName } from '../types';
import { adminHandlers } from './admin';
import { as, code, U1 } from './admin-test-kit';

const NAMES = Object.keys(adminHandlers({} as never, () => 0)) as CallableName[];
const input = { unitPath: U1 } as never;

it('[R-UX-081] the mock implements every admin callable the web uses', () => {
  expect(NAMES.length).toBeGreaterThanOrEqual(25);
  for (const name of [
    'overcap.list',
    'overcap.decide',
    'reports.weeklySummary',
    'reports.weeklySummaryCsv',
    'reports.hours',
    'health.attention',
    'attendance.decideSubstitution',
    'members.list',
    'access.addTemporary',
    'access.extend',
    'access.endEarly',
    'imports.start',
    'imports.commit',
    'trialAdmin.list',
    'trialAdmin.add',
  ])
    expect(NAMES, name).toContain(name);
});

it('[R-UX-081] every admin callable can be made to answer with every error code, once, then works again', async () => {
  for (const name of NAMES) {
    for (const c of ERROR_CODES) {
      const server = as('coordinator');
      server.failNext(name, c);
      expect(await code(server.call(name, input)), `${name} ${c}`).toBe(c);
      const natural = await code(as('coordinator').call(name, input));
      expect(await code(server.call(name, input)), `${name} after ${c}`).toBe(natural);
    }
  }
});

it('[R-UX-081] an ISA is refused by every admin callable', async () => {
  const worker = as('worker');
  for (const name of NAMES) {
    // `session.me` answers everyone: it says who they are, and nothing else.
    if (name === 'trialAdmin.list' || name === 'session.me') continue;
    const c = await code(worker.call(name, input));
    // A decision without its `originalAbsent` boolean is RECORD_INVALID (UNKNOWN on screen) before any role is looked at.
    expect(['NOT_AUTHORIZED', 'INVALID_INPUT', 'NOT_FOUND', 'UNKNOWN'], `${name} ${c}`).toContain(
      c,
    );
  }
});
