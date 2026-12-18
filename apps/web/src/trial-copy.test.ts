import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { S } from './copy';

const md = readFileSync(
  new URL('../../../docs/tasks/T2-017-trial-copy.md', import.meta.url),
  'utf8',
);
const flat = (t: string) => t.replace(/\*\*/g, '').replace(/\s+/g, ' ').trim();
const cell = (key: string) => new RegExp(`^\\|[^|]*${key}[^|]*\\| "(.*)" \\|$`, 'm').exec(md)?.[1];

describe('trial copy is word for word', () => {
  it('[R-PRV-034] the trial notice matches the approved text, block by block', () => {
    const start = md.indexOf('> **Trial notice');
    const end = md.indexOf('> [**I agree to take part**]');
    const approved = flat(
      md
        .slice(start, end)
        .split('\n')
        .map((l) => l.replace(/^>\s?/, '').replace(/^- /, ''))
        .join(' '),
    );
    const ours = flat(S.trial.notice.blocks.map((b) => b.text).join(' '));
    expect(ours).toBe(approved);
    expect(S.trial.notice.agree).toBe('I agree to take part');
    expect(S.trial.notice.notNow).toBe('Not now');
  });

  it('[R-PRV-034] the banner, notes, footer, deletion and purge texts match the table exactly', () => {
    expect(S.trial.banner).toBe(cell('`trial.banner`'));
    expect(S.trial.editorNote).toBe(cell('`trial.editorNote`'));
    expect(S.trial.overcapNote).toBe(cell('`trial.overcapNote`'));
    expect(S.trial.footer).toBe(cell('`trial.footer`'));
    expect(S.trial.endNotice.title).toBe(cell('`trial.endNotice.title`'));
    expect(S.trial.endNotice.body).toBe(cell('`trial.endNotice.body`'));
    expect(S.trial.endNotice.bodyNoDownload).toBe(cell('`trial.endNotice.bodyNoDownload`'));
    // The short body is the full one without its last sentence, and nothing else.
    expect(S.trial.endNotice.body.startsWith(S.trial.endNotice.bodyNoDownload)).toBe(true);
    expect(S.trial.purgeDone).toBe(cell('Purge done'));
    expect(S.legal.a11y).toBe(cell('`legal.a11y`'));
  });

  it('[R-PRV-034] the sign-in lines and the invite email match the approved text', () => {
    expect(`"${S.signin.sent}"`).toBe(`"${/`signin.sent`: "(.*)"/.exec(md)?.[1]}"`);
    expect(S.signin.trialLine).toBe(
      /`signin.trialLine` \(under the email field\): "(.*)"/.exec(md)?.[1],
    );
    expect(S.signin.microsoftBlocked).toBe(/`signin.microsoftBlocked`: "(.*)"/.exec(md)?.[1]);
    const invite = /Subject: "(.*?)"\. Body: "(.*?)"\n\n/s.exec(md);
    expect(S.trial.invite.subject).toBe(invite?.[1]);
    expect(S.trial.invite.body).toBe(flat(invite?.[2] ?? ''));
  });
});
