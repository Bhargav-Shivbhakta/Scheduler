import type { Clock, DirectoryPort, Log, QueueTx, TxRunner } from './ports';

export interface ConsumerDeps extends Clock {
  readonly run: TxRunner;
  readonly directory: DirectoryPort;
  readonly log: Log;
}

export interface Scope {
  readonly d: ConsumerDeps;
  readonly tx: QueueTx;
  readonly orgId: string;
  readonly eventId: string;
  readonly p: Readonly<Record<string, unknown>>;
}

export type Handler = (s: Scope) => Promise<void>;
