import { forgetDevice } from './devices';
import { providerKey } from './hash';
import type { MessageRef, Recipient } from './ports';
import type { Rendered } from './render';
import type { SenderDeps } from './sender';
import { MAX_DEVICES, type OutboxDoc } from './types';

/** Pushes to each device; a token the push service calls dead is forgotten (Legal N10-7). */
export async function pushAll(
  d: SenderDeps,
  ref: MessageRef,
  r: Rendered,
  doc: OutboxDoc,
  rec: Recipient,
) {
  let failed = false;
  for (const [n, token] of rec.pushTokens.slice(0, MAX_DEVICES).entries()) {
    const key = providerKey(ref.id, `push${n}`);
    try {
      const result = await d.push.send({
        token,
        title: r.pushTitle,
        body: r.pushBody,
        link: r.link,
        key,
      });
      if (result === 'invalid_token') await forget(d, ref.orgId, doc.recipientId, token);
    } catch {
      // Every device is tried; the message is retried afterwards if any one failed.
      failed = true;
    }
  }
  if (failed) throw new Error('PUSH_FAILED');
}

async function forget(d: SenderDeps, orgId: string, pid: string, token: string): Promise<void> {
  try {
    await d.run((tx) => forgetDevice(tx, orgId, pid, token));
  } catch {
    d.log('device cleanup failed', { kind: 'push' });
  }
}
