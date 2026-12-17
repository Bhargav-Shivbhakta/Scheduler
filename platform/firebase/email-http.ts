/** Where provider secrets come from (Secret Manager, bound by the function). Never logged. */
export interface SecretPort {
  get(name: string): Promise<string>;
}

export interface EmailRequest {
  readonly to: string;
  readonly from: string;
  readonly replyTo: string;
  readonly subject: string;
  readonly text: string;
  readonly key: string;
}

export type EmailProvider = 'resend' | 'postmark';

export interface EmailConfig {
  readonly provider: EmailProvider;
  /** Name of the secret that holds the provider API key (Secret Manager). */
  readonly secretName: string;
}

export type FetchLike = (
  url: string,
  init: { method: 'POST'; headers: Record<string, string>; body: string },
) => Promise<{ ok: boolean; status: number }>;

interface Call {
  readonly url: string;
  readonly headers: Record<string, string>;
  readonly body: object;
}

/**
 * One request per provider. Text only: no HTML, so no tracking pixel; click and open tracking
 * are switched off where the request controls them (Legal N10-6), and no tag or metadata
 * carries a person.
 */
const BUILDERS: Record<EmailProvider, (r: EmailRequest, apiKey: string) => Call> = {
  resend: (r, apiKey) => ({
    url: 'https://api.resend.com/emails',
    headers: { Authorization: `Bearer ${apiKey}`, 'Idempotency-Key': r.key },
    body: { from: r.from, to: [r.to], reply_to: r.replyTo, subject: r.subject, text: r.text },
  }),
  postmark: (r, apiKey) => ({
    url: 'https://api.postmarkapp.com/email',
    headers: { 'X-Postmark-Server-Token': apiKey },
    body: {
      From: r.from,
      To: r.to,
      ReplyTo: r.replyTo,
      Subject: r.subject,
      TextBody: r.text,
      TrackOpens: false,
      TrackLinks: 'None',
      MessageStream: 'outbound',
    },
  }),
};

/**
 * Sends one email through the provider named in config (R-NOT-016). The key comes from Secret
 * Manager at send time. A failure throws a fixed sentence with the status only: never the
 * address, the text or the key. The sender retries; Resend also drops a repeat of the same
 * idempotency key.
 */
export function createEmailSender(config: EmailConfig, secrets: SecretPort, fetchImpl: FetchLike) {
  const build = BUILDERS[config.provider] as ((r: EmailRequest, k: string) => Call) | undefined;
  if (build === undefined) throw new Error('EMAIL_PROVIDER_UNKNOWN');
  return {
    async send(req: EmailRequest): Promise<void> {
      const call = build(req, await secrets.get(config.secretName));
      const res = await fetchImpl(call.url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...call.headers },
        body: JSON.stringify(call.body),
      }).catch(() => {
        throw new Error('EMAIL_NETWORK');
      });
      if (!res.ok) throw new Error(`EMAIL_REJECTED_${res.status}`);
    },
  };
}
