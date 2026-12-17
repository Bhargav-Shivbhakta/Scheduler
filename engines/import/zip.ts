import { inflateRawSync } from 'node:zlib';
import { ImportError } from './errors';
import { MAX_UNZIPPED_BYTES, MAX_ZIP_ENTRIES } from './limits';

export interface ZipEntry {
  readonly name: string;
  readonly method: number;
  readonly compressedSize: number;
  readonly size: number;
  readonly offset: number;
}

const bad = (why: string): ImportError =>
  new ImportError('BAD_FILE', `The file is not a valid workbook (${why}).`);

function view(bytes: Uint8Array): DataView {
  return new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
}

function findEnd(bytes: Uint8Array): number {
  const v = view(bytes);
  const lowest = Math.max(0, bytes.length - 22 - 0xffff);
  for (let i = bytes.length - 22; i >= lowest; i--)
    if (v.getUint32(i, true) === 0x06054b50) return i;
  throw bad('no directory');
}

function entryAt(bytes: Uint8Array, at: number): { entry: ZipEntry; next: number } {
  const v = view(bytes);
  if (at + 46 > bytes.length || v.getUint32(at, true) !== 0x02014b50) throw bad('directory');
  const flags = v.getUint16(at + 8, true);
  const compressedSize = v.getUint32(at + 20, true);
  const size = v.getUint32(at + 24, true);
  if ((flags & 1) !== 0 || size === 0xffffffff || compressedSize === 0xffffffff)
    throw bad('unsupported');
  const nameLen = v.getUint16(at + 28, true);
  const name = new TextDecoder().decode(bytes.subarray(at + 46, at + 46 + nameLen));
  const entry = {
    name,
    method: v.getUint16(at + 10, true),
    compressedSize,
    size,
    offset: v.getUint32(at + 42, true),
  };
  return {
    entry,
    next: at + 46 + nameLen + v.getUint16(at + 30, true) + v.getUint16(at + 32, true),
  };
}

/** Reads the central directory. Encrypted, ZIP64 and over-sized archives are refused. */
export function listEntries(bytes: Uint8Array): ZipEntry[] {
  const v = view(bytes);
  const end = findEnd(bytes);
  const count = v.getUint16(end + 10, true);
  if (count > MAX_ZIP_ENTRIES) throw bad('too many parts');
  let at = v.getUint32(end + 16, true);
  const out: ZipEntry[] = [];
  let total = 0;
  for (let i = 0; i < count; i++) {
    const { entry, next } = entryAt(bytes, at);
    total += entry.size;
    if (total > MAX_UNZIPPED_BYTES)
      throw new ImportError('FILE_TOO_LARGE', 'The workbook is too large once unzipped.');
    out.push(entry);
    at = next;
  }
  return out;
}

/** The bytes of one part, inflated with a hard output cap (the declared size is not trusted). */
export function readEntry(bytes: Uint8Array, e: ZipEntry): Uint8Array {
  const v = view(bytes);
  if (e.offset + 30 > bytes.length || v.getUint32(e.offset, true) !== 0x04034b50) throw bad('part');
  const start = e.offset + 30 + v.getUint16(e.offset + 26, true) + v.getUint16(e.offset + 28, true);
  const raw = bytes.subarray(start, start + e.compressedSize);
  if (raw.length !== e.compressedSize) throw bad('part');
  if (e.method === 0) return raw;
  if (e.method !== 8) throw bad('unsupported');
  try {
    return inflateRawSync(raw, { maxOutputLength: Math.max(1, e.size) });
  } catch {
    throw bad('part');
  }
}
