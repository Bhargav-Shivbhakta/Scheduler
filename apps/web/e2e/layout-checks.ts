import AxeBuilder from '@axe-core/playwright';
import { expect, type Page } from '@playwright/test';

export interface Viewport {
  readonly name: string;
  readonly width: number;
  readonly height: number;
}

/** The design system's gallery, bp-xs (240) to bp-tv (3840). */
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
      if (style.position === 'absolute' && el.clientWidth <= 1) continue;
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

export async function axeViolations(page: Page) {
  const results = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
    .analyze();
  return results.violations.map(
    (v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(' | ')}`,
  );
}

export async function expectLayoutAndAxeClean(page: Page): Promise<void> {
  expect(await findLayoutProblems(page)).toEqual([]);
  expect(await axeViolations(page)).toEqual([]);
}

/** Visible interactive elements smaller than the minimum touch target (CSS px). */
export async function smallTargets(page: Page, min: number): Promise<string[]> {
  return page.evaluate((limit) => {
    const sel = 'a[href], button, select, input:not([type=checkbox]):not([type=radio]), label';
    const out: string[] = [];
    for (const el of Array.from(document.querySelectorAll<HTMLElement>(sel))) {
      if (el.closest('.app-skip') || (el.tagName === 'LABEL' && !el.querySelector('input')))
        continue;
      const r = el.getBoundingClientRect();
      if (r.width === 0 && r.height === 0) continue;
      if (r.width + 0.5 < limit || r.height + 0.5 < limit) {
        out.push(
          `${el.tagName.toLowerCase()} "${(el.textContent ?? '').trim().slice(0, 30)}" ${Math.round(r.width)}x${Math.round(r.height)}`,
        );
      }
    }
    return out;
  }, min);
}

/** Tab, sidebar and button labels that break onto more than one line (they must stay on one). A button whose label holds two people's names may wrap: it carries `app-btn--wrap`. */
export async function wrappedLabels(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const sel =
      '.sc-tabbar .app-link__text, .app-sidebar .app-link__text, button.sc-btn:not(.app-btn--wrap)';
    const out: string[] = [];
    for (const el of Array.from(document.querySelectorAll<HTMLElement>(sel))) {
      if (el.getBoundingClientRect().width === 0) continue;
      const tops = new Set<number>();
      const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
      for (let n = walker.nextNode(); n !== null; n = walker.nextNode()) {
        if ((n.textContent ?? '').trim() === '') continue;
        const range = document.createRange();
        range.selectNodeContents(n);
        for (const r of Array.from(range.getClientRects())) tops.add(Math.round(r.top / 4));
      }
      if (tops.size > 1) out.push(`"${(el.textContent ?? '').trim().slice(0, 40)}" wraps`);
    }
    return out;
  });
}
