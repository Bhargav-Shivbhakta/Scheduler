import { expect, it } from 'vitest';
import { S } from '../copy';
import { endNotice } from './trial-end';

const ENDS = '2027-03-31T07:00:00Z';
const at = (daysBefore: number) => Date.parse(ENDS) - daysBefore * 86_400_000;
const base = {
  endsAtIso: ENDS,
  providerLive: false,
  downloadLive: true,
  timeZone: 'America/Los_Angeles',
};

it('[R-PRV-033] the notice shows from 14 days before without a mail provider and from 7 days with one, edges inside', () => {
  expect(endNotice({ ...base, now: at(14.01) })).toBeUndefined();
  expect(endNotice({ ...base, now: at(14) })).toBeDefined();
  expect(endNotice({ ...base, providerLive: true, now: at(7.01) })).toBeUndefined();
  expect(endNotice({ ...base, providerLive: true, now: at(7) })).toBeDefined();
});

it('[R-PRV-034] the text is the approved combined notice with the end date in the org zone, and the download sentence follows the flag both ways', () => {
  const full = endNotice({ ...base, now: at(3) });
  expect(full?.title).toBe('The trial ends on Mar 31, 2027 (PDT)');
  expect(full?.body).toContain('Download your records first from More → Privacy');
  const short = endNotice({ ...base, downloadLive: false, now: at(3) });
  expect(short?.body).not.toContain('Download');
  expect(short?.body).toBe(
    S.trial.endNotice.bodyNoDownload.replace('{TRIAL_END_DATE}', 'Mar 31, 2027 (PDT)'),
  );
});

it('[R-PRV-034] a missing or bad end date gives no notice', () => {
  expect(endNotice({ ...base, endsAtIso: '', now: 0 })).toBeUndefined();
  expect(endNotice({ ...base, endsAtIso: 'nope', now: 0 })).toBeUndefined();
});
