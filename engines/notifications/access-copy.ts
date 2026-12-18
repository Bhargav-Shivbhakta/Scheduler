/** Access window notices (P-49), generic words; a use case words them for its own people (`MailConfig.copy`). */
export const ACCESS_COPY: Readonly<Record<string, string>> = {
  access_welcome:
    'Your access for {unit} in {product} is open from {startDate} until 11:59 PM {TZ} on {endDate}. Read how {product} uses your information: {privacyLink}.',
  access_ending:
    'Your access for {unit} ends at 11:59 PM {TZ} on {date}. Ask your coordinator if you need longer.',
  access_extended: 'Your access to {unit} now lasts until 11:59 PM {TZ} on {date}.',
  access_reopened: 'Your access to {unit} is open again until 11:59 PM {TZ} on {date}.',
  access_endedEarly:
    'Your access to {unit} now ends at 11:59 PM {TZ} on {date}. {shifts} and offered to others. Ask your coordinator if you have questions.',
  'access_endedEarly.none':
    'Your access to {unit} now ends at 11:59 PM {TZ} on {date}. Ask your coordinator if you have questions.',
  'access_endedEarly.pending':
    'Your access to {unit} now ends at 11:59 PM {TZ} on {date}. Any shifts after that date will be released and offered to others. Ask your coordinator if you have questions.',
  access_ended:
    "Your access to {unit} in {product} ended at 11:59 PM {TZ} on {date}. Any shifts after that date were released. Your records are kept under the university's rules. To get a copy or ask for a correction, write to your coordinator or {PRIVACY_CONTACT}.",
  access_ending_admin: '{n} accesses in {unit} end in the next 7 days. Open People to review them.',
  'access_ending_admin.one': '1 access in {unit} ends in the next 7 days.',
};

/** The access kinds whose sentence has `{slots}` that the facts port fills. */
export const ACCESS_SLOTTED: readonly string[] = Object.keys(ACCESS_COPY).filter(
  (k) => !k.includes('.'),
);

/** Early end: no shifts left (0), release not done yet ("pending"), or a count (the main sentence). */
export const endedEarlyKey = (count: unknown): string =>
  count === 0
    ? 'access_endedEarly.none'
    : count === 'pending'
      ? 'access_endedEarly.pending'
      : 'access_endedEarly';
