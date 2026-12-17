import { createHash } from 'node:crypto';

export const sha256Hex = (value: string): string =>
  createHash('sha256').update(value).digest('hex');

/** The idempotency key sent to a provider: a hash, so no person ID leaves the platform. */
export const providerKey = (messageId: string, channel: string): string =>
  `${sha256Hex(messageId).slice(0, 32)}:${channel}`;
