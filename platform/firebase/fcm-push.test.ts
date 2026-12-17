import { expect, it } from 'vitest';
import { createFcmPush, type MessagingLike } from './fcm-push';

const req = {
  token: 'tok-secret',
  title: 'T',
  body: 'B',
  link: 'https://app.test/x',
  key: 'abcd:push0',
};

it('sends a web push whose topic comes from the message key', async () => {
  const sent: unknown[] = [];
  const m: MessagingLike = { send: (msg) => (sent.push(msg), Promise.resolve('id')) };
  expect(await createFcmPush(m).send({ ...req, key: 'a'.repeat(40) + ':push0' })).toBe('sent');
  expect(sent).toEqual([
    {
      token: 'tok-secret',
      notification: { title: 'T', body: 'B' },
      webpush: { fcmOptions: { link: 'https://app.test/x' }, headers: { Topic: 'a'.repeat(32) } },
    },
  ]);
});

it('answers invalid_token for a dead device token', async () => {
  for (const code of [
    'messaging/registration-token-not-registered',
    'messaging/invalid-registration-token',
  ]) {
    const m: MessagingLike = {
      send: () => Promise.reject(Object.assign(new Error('x'), { code })),
    };
    expect(await createFcmPush(m).send(req)).toBe('invalid_token');
  }
});

it('throws a fixed error that never holds the token or the payload', async () => {
  const boom = (e: unknown): MessagingLike => ({ send: () => Promise.reject(e) });
  for (const e of [
    new Error('quota for tok-secret B'),
    null,
    { code: 7 },
    { code: 'messaging/unavailable' },
  ]) {
    const err = await createFcmPush(boom(e))
      .send(req)
      .catch((x: Error) => x);
    expect((err as Error).message).toBe('PUSH_FAILED');
  }
});
