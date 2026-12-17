import { runUnfilledAlerts } from './alerts';
import { consumeDomainEvent } from './consumer';
import { runFanOut } from './jobs';
import { runSender } from './sender';
import type { AlertCandidate } from './ports';
import { ORG, type World } from './testing.ports.fakes';

/** The jobs the scheduler runs, wired to a test world. */
export function jobsOf(w: World) {
  const base = { now: w.now, newId: w.newId, run: w.run };
  return {
    consume: (id: string) =>
      consumeDomainEvent(
        { ...base, directory: w.directory, log: (m, d) => void w.logs.push([m, d]) },
        ORG,
        id,
      ),
    fanOut: () => runFanOut({ ...base, jobs: w.jobs, audience: w.audience, log: w.log }),
    send: () => runSender(w.sender()),
    alerts: (...c: AlertCandidate[]) =>
      runUnfilledAlerts({
        ...base,
        source: { candidates: () => Promise.resolve(c) },
        directory: w.directory,
        log: w.log,
      }),
  };
}

export const emitEvent = (w: World, id: string, type: string, payload: unknown): void =>
  w.store.seed(`orgs/${ORG}/domainEvents/${id}`, { type, payload, at: 'x' });
