import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { S } from '../copy';
import { TrialBanner } from './TrialBanner';

describe('trial banner', () => {
  it('[R-PRV-034] shows the approved words with no close button in a trial org, and nothing elsewhere', () => {
    const html = renderToStaticMarkup(<TrialBanner show />);
    expect(html).toContain(S.trial.banner);
    expect(html).not.toMatch(/<button|onclick|aria-hidden/i);
    expect(renderToStaticMarkup(<TrialBanner show={false} />)).toBe('');
  });
});
