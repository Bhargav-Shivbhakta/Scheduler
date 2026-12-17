import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';

const icon = (name: string) => readFileSync(new URL(`../../public/icons/${name}`, import.meta.url));
const source = new URL(
  '../../../../design-system/project/assets/Icon candidates/quarters.svg',
  import.meta.url,
);
const size = (png: Buffer) => [png.readUInt32BE(16), png.readUInt32BE(20)];

it('P-45: the app icons are the finished Quarters mark, at the sizes the manifest and iOS need', () => {
  expect(size(icon('icon-192.png'))).toEqual([192, 192]);
  expect(size(icon('icon-512.png'))).toEqual([512, 512]);
  expect(size(icon('icon-maskable-512.png'))).toEqual([512, 512]);
  expect(size(icon('apple-touch-icon.png'))).toEqual([180, 180]);
  expect(size(icon('favicon-32.png'))).toEqual([32, 32]);
  expect(icon('icon.svg').equals(readFileSync(source))).toBe(true);
});

it('P-45: the committed PNGs are exactly what the icons script generates (none edited by hand)', () => {
  const names = ['icon-192.png', 'icon-512.png', 'icon-maskable-512.png', 'apple-touch-icon.png'];
  const before = names.map((n) => icon(n));
  execFileSync('node', ['scripts/make-icons.mjs'], { cwd: new URL('../..', import.meta.url) });
  names.forEach((n, i) => expect(icon(n).equals(before[i] as Buffer), n).toBe(true));
}, 60_000);
