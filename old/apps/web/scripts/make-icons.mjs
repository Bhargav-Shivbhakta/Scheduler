// Generates the app icons from the finished "Quarters" mark (decision P-45):
//   design-system/project/assets/Icon candidates/quarters.svg
// No dependencies: the two shapes are rasterised here with 4x4 supersampling. Do not edit the
// PNGs by hand; change the source SVG and run `pnpm --filter @scheduler/web icons`.
import { deflateSync } from 'node:zlib';
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const SOURCE = new URL(
  '../../../design-system/project/assets/Icon candidates/quarters.svg',
  import.meta.url,
);
const OUT = new URL('../public/icons/', import.meta.url);

const PINE = [0x1f, 0x6b, 0x58];
const WHITE = [255, 255, 255];
const MINT = [0xe1, 0xef, 0xe9];
const R = 170; // radius of both quarter discs, in the 512 design grid
const BG_RADIUS = 112; // corner radius of the rounded icon
const STROKE = 16;

/** The geometry below is the SVG's. Stop if the source changes, so the two never drift apart. */
function checkSource(svg) {
  const needed = [
    'rx="112"',
    'fill="#1f6b58"',
    'M130 130H300A170 170 0 0 1 130 300Z',
    'M382 382H212A170 170 0 0 1 382 212Z',
    'fill="#e1efe9"',
    'stroke-width="16"',
  ];
  for (const part of needed) {
    if (!svg.includes(part))
      throw new Error(`quarters.svg changed (${part}); update make-icons.mjs`);
  }
}

const hypot = Math.hypot;

/** Inside the first quarter disc: right angle at (130,130), reaching toward +x and +y. */
const inFirst = (x, y) => x >= 130 && y >= 130 && hypot(x - 130, y - 130) <= R;

/** Distance from (x,y) to the outline of the second quarter disc: right angle at (382,382). */
function outlineDistance2(x, y) {
  const cx = 382;
  const cy = 382;
  const edgeY = hypot(Math.max(cx - R - x, x - cx, 0), y - cy);
  const edgeX = hypot(x - cx, Math.max(cy - R - y, y - cy, 0));
  const d = hypot(x - cx, y - cy);
  const angleOk = x <= cx && y <= cy;
  const arc = angleOk
    ? Math.abs(d - R)
    : Math.min(hypot(x - (cx - R), y - cy), hypot(x - cx, y - (cy - R)));
  return Math.min(edgeY, edgeX, arc);
}
const inSecond = (x, y) => x <= 382 && y <= 382 && hypot(x - 382, y - 382) <= R;

/** Colour of one sample in the 512 design grid; null when transparent. */
function sample(x, y, rounded) {
  if (rounded) {
    const dx = Math.max(BG_RADIUS - x, x - (512 - BG_RADIUS), 0);
    const dy = Math.max(BG_RADIUS - y, y - (512 - BG_RADIUS), 0);
    if (hypot(dx, dy) > BG_RADIUS) return null;
  }
  if (inSecond(x, y)) return outlineDistance2(x, y) <= STROKE / 2 ? PINE : MINT;
  if (outlineDistance2(x, y) <= STROKE / 2) return PINE;
  return inFirst(x, y) ? WHITE : PINE;
}

function pixel(px, py, size, rounded) {
  const N = 4;
  let r = 0;
  let g = 0;
  let b = 0;
  let a = 0;
  for (let i = 0; i < N; i++) {
    for (let j = 0; j < N; j++) {
      const c = sample(
        ((px + (i + 0.5) / N) * 512) / size,
        ((py + (j + 0.5) / N) * 512) / size,
        rounded,
      );
      if (c === null) continue;
      r += c[0];
      g += c[1];
      b += c[2];
      a += 1;
    }
  }
  return a === 0 ? [0, 0, 0, 0] : [r / a, g / a, b / a, (a / (N * N)) * 255].map(Math.round);
}

function crc32(buf) {
  let c = ~0;
  for (const b of buf) {
    c ^= b;
    for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (0xedb88320 & -(c & 1));
  }
  return ~c >>> 0;
}

function chunk(type, data) {
  const head = Buffer.alloc(8);
  head.writeUInt32BE(data.length, 0);
  head.write(type, 4, 'ascii');
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([head.subarray(4), data])), 0);
  return Buffer.concat([head, data, crc]);
}

function png(size, rounded) {
  const raw = Buffer.alloc(size * (size * 4 + 1));
  for (let y = 0; y < size; y++) {
    const row = y * (size * 4 + 1);
    for (let x = 0; x < size; x++) raw.set(pixel(x, y, size, rounded), row + 1 + x * 4);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr.set([8, 6, 0, 0, 0], 8);
  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  return Buffer.concat([
    sig,
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw)),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

export function build() {
  checkSource(readFileSync(SOURCE, 'utf8'));
  mkdirSync(OUT, { recursive: true });
  const out = (name, size, rounded) => writeFileSync(new URL(name, OUT), png(size, rounded));
  // The glyph sits inside the middle 50% of the square, well within the 80% maskable safe zone
  // (a circle of radius 40%), so the full-bleed versions lose nothing when a platform crops them.
  out('icon-192.png', 192, true);
  out('icon-512.png', 512, true);
  out('icon-maskable-512.png', 512, false);
  out('apple-touch-icon.png', 180, false);
  out('favicon-32.png', 32, true);
  copyFileSync(SOURCE, new URL('icon.svg', OUT));
}

if (process.argv[1] === fileURLToPath(import.meta.url)) build();
