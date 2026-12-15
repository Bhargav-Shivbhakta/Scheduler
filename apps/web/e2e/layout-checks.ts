import AxeBuilder from '@axe-core/playwright';
import { expect, type Page } from '@playwright/test';

export interface Viewport {
  readonly name: string;
  readonly width: number;
  readonly height: number;
}

export const VIEWPORTS: readonly Viewport[] = [
  { name: 'tiny 240x320', width: 240, height: 320 },
  { name: 'small phone 320x568', width: 320, height: 568 },
  { name: 'phone 360x800', width: 360, height: 800 },
  { name: 'phone 390x844', width: 390, height: 844 },
  { name: 'phone 412x915', width: 412, height: 915 },
  { name: 'foldable folded 673x841', width: 673, height: 841 },
  { name: 'foldable open 1346x841', width: 1346, height: 841 },
  { name: 'tablet portrait 768x1024', width: 768, height: 1024 },
  { name: 'tablet landscape 1024x768', width: 1024, height: 768 },
  { name: 'laptop 1366x768', width: 1366, height: 768 },
  { name: 'desktop 1920x1080', width: 1920, height: 1080 },
  { name: 'desktop 2560x1440', width: 2560, height: 1440 },
  { name: 'tv 3840x2160', width: 3840, height: 2160 },
];

/** Returns a description of every overflow or clipped-text problem on the page. */
export async function findLayoutProblems(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const problems: string[] = [];
    const doc = document.documentElement;
    if (doc.scrollWidth > doc.clientWidth) {
      problems.push(`page scrolls horizontally (${doc.scrollWidth} > ${doc.clientWidth})`);
    }
    const clips = (v: string) => v === 'hidden' || v === 'clip';
    for (const el of Array.from(document.body.querySelectorAll<HTMLElement>('*'))) {
      const hasText = Array.from(el.childNodes).some(
        (n) => n.nodeType === Node.TEXT_NODE && (n.textContent ?? '').trim() !== '',
      );
      if (!hasText) continue;
      const style = getComputedStyle(el);
      const name = el.tagName.toLowerCase();
      if (clips(style.overflowX) && el.scrollWidth > el.clientWidth) {
        problems.push(`text clipped horizontally in <${name}>`);
      }
      if (clips(style.overflowY) && el.scrollHeight > el.clientHeight) {
        problems.push(`text clipped vertically in <${name}>`);
      }
    }
    return problems;
  });
}

export async function expectLayoutAndAxeClean(page: Page): Promise<void> {
  expect(await findLayoutProblems(page)).toEqual([]);
  const results = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
    .analyze();
  expect(results.violations).toEqual([]);
}
