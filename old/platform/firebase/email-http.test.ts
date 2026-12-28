import { expect, it } from 'vitest';
import { createEmailSender, type FetchLike } from './email-http';

const req = {
  to: 'a@u.test',
  from: 'S <n@s.test>',
  replyTo: 'h@s.test',
  subject: 'Sub',
  text: 'Body',
  key: 'k1',
};
const secrets = { get: () => Promise.resolve('API-KEY') };
function recorder(status = 200) {
  const calls: { url: string; init: { headers: Record<string, string>; body: string } }[] = [];
  const fetchImpl: FetchLike = (url, init) => (
    calls.push({ url, init }),
    Promise.resolve({ ok: status < 300, status })
  );
  return { calls, fetchImpl };
}

it('sends through Resend with the idempotency key and text only', async () => {
  const { calls, fetchImpl } = recorder();
  await createEmailSender({ provider: 'resend', secretName: 'email-key' }, secrets, fetchImpl).send(
    req,
  );
  expect(calls[0]?.url).toBe('https://api.resend.com/emails');
  expect(calls[0]?.init.headers).toMatchObject({
    Authorization: 'Bearer API-KEY',
    'Idempotency-Key': 'k1',
  });
  const body = JSON.parse(calls[0]?.init.body ?? '');
  expect(body).toEqual({
    from: req.from,
    to: [req.to],
    reply_to: req.replyTo,
    subject: 'Sub',
    text: 'Body',
  });
});

it('sends through Postmark with tracking off', async () => {
  const { calls, fetchImpl } = recorder();
  await createEmailSender(
    { provider: 'postmark', secretName: 'email-key' },
    secrets,
    fetchImpl,
  ).send(req);
  const body = JSON.parse(calls[0]?.init.body ?? '');
  expect(body).toMatchObject({ TrackOpens: false, TrackLinks: 'None', TextBody: 'Body' });
  expect(body.HtmlBody).toBeUndefined();
  expect(calls[0]?.init.headers['X-Postmark-Server-Token']).toBe('API-KEY');
});

it('refuses an unknown provider at start-up', () => {
  const { fetchImpl } = recorder();
  expect(() =>
    createEmailSender({ provider: 'x' as never, secretName: 'k' }, secrets, fetchImpl),
  ).toThrow('EMAIL_PROVIDER_UNKNOWN');
});

it('fails with a fixed message that holds no address, text or key', async () => {
  const bad = recorder(500);
  const sender = createEmailSender({ provider: 'resend', secretName: 'k' }, secrets, bad.fetchImpl);
  const err = (await sender.send(req).catch((e: Error) => e)) as Error;
  expect(err.message).toBe('EMAIL_REJECTED_500');
  const down = createEmailSender({ provider: 'resend', secretName: 'k' }, secrets, () =>
    Promise.reject(new Error('a@u.test API-KEY')),
  );
  expect(((await down.send(req).catch((e: Error) => e)) as Error).message).toBe('EMAIL_NETWORK');
});
