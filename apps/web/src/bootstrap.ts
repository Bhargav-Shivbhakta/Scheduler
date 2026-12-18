import type { UploadFile } from './api/client';
import type { Transport } from './api/transport';
import type { OrgConfig } from './app/org';
import type { PushPort } from './app/device';
import type { AuthPort } from './auth/session';

/** True in development and tests; false when the build is made with VITE_API_MODE=http. */
declare const __MOCKS__: boolean;

export interface Deps {
  readonly auth: AuthPort;
  readonly transport: Transport;
  readonly push: PushPort;
  readonly org: OrgConfig;
  /** The device clock corrected against the server's (P-56). */
  readonly now: () => number;
  /** Sends an import file to its one-time upload address; the mock keeps the file nowhere. */
  readonly upload?: UploadFile;
}

/**
 * Wires the app. Until the Cloud Functions backend is deployed the mock server answers every
 * callable (VITE_API_MODE=mock, the default). With VITE_API_MODE=http the build contains no mock
 * code at all: the mock files are only reached through the `__MOCKS__` branch, which the
 * bundler removes (checked in CI by `scripts/check-production.mjs`).
 */
export async function createDeps(): Promise<Deps> {
  if (__MOCKS__) return (await import('./bootstrap-mock')).createMockDeps();
  return (await import('./bootstrap-http')).createHttpDeps();
}
