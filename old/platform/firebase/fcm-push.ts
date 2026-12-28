/** The part of firebase-admin messaging this adapter uses (kept structural so tests need no SDK). */
export interface MessagingLike {
  send(message: {
    token: string;
    notification: { title: string; body: string };
    webpush: { fcmOptions: { link: string }; headers: { Topic: string } };
  }): Promise<string>;
}

export interface PushRequest {
  readonly token: string;
  readonly title: string;
  readonly body: string;
  readonly link: string;
  readonly key: string;
}

const DEAD_TOKEN = new Set([
  'messaging/registration-token-not-registered',
  'messaging/invalid-registration-token',
]);

/** Web Push `Topic`: at most 32 URL-safe characters; a second push with it replaces the first. */
const topicOf = (key: string): string => key.replace(/[^A-Za-z0-9_-]/g, '').slice(0, 32);

/**
 * Sends one web push through Firebase Cloud Messaging. FCM has no idempotency key, so the
 * message key becomes the Web Push `Topic`: a repeat of the same message replaces the earlier
 * one on the push service. A dead device token answers `invalid_token` (the caller forgets it);
 * any other failure throws with a fixed sentence (no token, no payload).
 */
export function createFcmPush(messaging: MessagingLike) {
  return {
    async send(req: PushRequest): Promise<'sent' | 'invalid_token'> {
      try {
        await messaging.send({
          token: req.token,
          notification: { title: req.title, body: req.body },
          webpush: { fcmOptions: { link: req.link }, headers: { Topic: topicOf(req.key) } },
        });
        return 'sent';
      } catch (error) {
        const code = (error as { code?: unknown } | null)?.code;
        if (typeof code === 'string' && DEAD_TOKEN.has(code)) return 'invalid_token';
        throw new Error('PUSH_FAILED');
      }
    },
  };
}
