// Generates the placeholder app icons (our own shapes, no third-party marks) as PNG files.
import { deflateSync } from 'node:zlib';
import { mkdirSync, writeFileSync } from 'node:fs';

const PINE = [31, 77, 58];
const WHITE = [255, 255, 255];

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

/** Pine square with a white calendar card (header bar plus a grid of day cells). */
function pixel(x, y, size, maskable) {
  const u = size / 100;
  const pad = maskable ? 24 : 18;
  const inCard = x >= pad * u && x < (100 - pad) * u && y >= (pad + 4) * u && y < (100 - pad) * u;
  if (!inCard) return PINE;
  if (y < (pad + 16) * u) return WHITE;
  const cell = ((x / u - pad) / ((100 - 2 * pad) / 3)) | 0;
  const row = ((y / u - pad - 16) / ((100 - 2 * pad - 16) / 2)) | 0;
  return (cell + row) % 2 === 0 ? [214, 232, 224] : WHITE;
}

function png(size, maskable) {
  const raw = Buffer.alloc(size * (size * 3 + 1));
  for (let y = 0; y < size; y++) {
    const row = y * (size * 3 + 1);
    for (let x = 0; x < size; x++) raw.set(pixel(x, y, size, maskable), row + 1 + x * 3);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr.set([8, 2, 0, 0, 0], 8);
  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  return Buffer.concat([
    sig,
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw)),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

mkdirSync(new URL('../public/icons/', import.meta.url), { recursive: true });
const out = (name, size, maskable) =>
  writeFileSync(new URL(`../public/icons/${name}`, import.meta.url), png(size, maskable));
out('icon-192.png', 192, false);
out('icon-512.png', 512, false);
out('icon-maskable-512.png', 512, true);
out('apple-touch-icon.png', 180, true);
