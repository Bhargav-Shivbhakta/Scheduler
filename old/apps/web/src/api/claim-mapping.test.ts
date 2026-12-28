import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { createClient } from './client';
import type { Transport } from './transport';

/** Decision T-47: `slots.claim` is Booking's `claimAny`. The browser names the exam, never a slot. */
it('claims through the one slots.claim callable, naming only the exam', async () => {
  const calls: { name: string; input: unknown }[] = [];
  const transport: Transport = {
    call(name, input) {
      calls.push({ name, input });
      return Promise.resolve({ slotPath: 'p', state: 'assigned', existing: false });
    },
  };
  await createClient({ transport }).claim('orgs/o/units/u/events/e1');
  expect(calls).toEqual([
    { name: 'slots.claim', input: { eventPath: 'orgs/o/units/u/events/e1' } },
  ]);
});

it('has no separate claim-this-slot callable in the contract', () => {
  const source = readFileSync(new URL('./types.ts', import.meta.url), 'utf8');
  expect(source).toContain("'slots.claim'");
  expect(source).not.toMatch(/'slots\.claim(Slot|Specific|ById)'/);
  expect(source).toContain("Booking's `claimAny`");
});
