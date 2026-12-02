import { inflateRawSync } from 'node:zlib';
import { zipSync } from 'fflate';
import { ApiError } from './http';

const MAX_ENTRIES = 256;
const MAX_PART_BYTES = 2 * 1024 * 1024;
const MAX_EXPANDED_BYTES = 8 * 1024 * 1024;
const END = 0x06054b50;
const CENTRAL = 0x02014b50;
const LOCAL = 0x04034b50;
const RESERVED_NAMES = new Set(Object.getOwnPropertyNames(Object.prototype));

function malformed(): never {
  throw new ApiError(422, 'Invalid or unsupported DOCX archive.');
}

function expandedTooLarge(): never {
  throw new ApiError(413, 'Expanded DOCX archive is too large.');
}

function findEnd(input: Buffer): number {
  const first = Math.max(0, input.length - 22 - 0xffff);
  for (let offset = input.length - 22; offset >= first; offset--) {
    if (input.readUInt32LE(offset) === END && offset + 22 + input.readUInt16LE(offset + 20) === input.length) {
      return offset;
    }
  }
  return malformed();
}

function partName(name: string): boolean {
  return name.length <= 240 && name.replace(/\/$/, '').split('/').every((segment) =>
    /^[A-Za-z0-9_\[\]. @-]+$/.test(segment) && segment !== '.' && segment !== '..' &&
    !RESERVED_NAMES.has(segment),
  );
}

/** Reads bounded ZIP parts, then rebuilds a canonical stored ZIP for Mammoth. */
export function boundedDocx(input: Buffer): Buffer {
  const end = findEnd(input);
  const count = input.readUInt16LE(end + 10);
  const centralStart = input.readUInt32LE(end + 16);
  if (input.readUInt32LE(end + 4) !== 0 || input.readUInt16LE(end + 8) !== count ||
      count === 0 || centralStart + input.readUInt32LE(end + 12) !== end) malformed();
  if (count > MAX_ENTRIES) expandedTooLarge();

  const parts: Record<string, Uint8Array> = Object.create(null);
  const partNames = new Set<string>();
  let cursor = centralStart;
  let total = 0;
  for (let i = 0; i < count; i++) {
    if (cursor + 46 > end || input.readUInt32LE(cursor) !== CENTRAL) malformed();
    const flags = input.readUInt16LE(cursor + 8);
    const method = input.readUInt16LE(cursor + 10);
    const compressed = input.readUInt32LE(cursor + 20);
    const expanded = input.readUInt32LE(cursor + 24);
    const nameLength = input.readUInt16LE(cursor + 28);
    const next = cursor + 46 + nameLength + input.readUInt16LE(cursor + 30) + input.readUInt16LE(cursor + 32);
    const local = input.readUInt32LE(cursor + 42);
    if (next > end || (flags & ~(0x800 | 0x08 | 0x06)) !== 0 || (method !== 0 && method !== 8) ||
        input.readUInt16LE(cursor + 34) !== 0 || local + 30 > centralStart || input.readUInt32LE(local) !== LOCAL ||
        input.readUInt16LE(local + 6) !== flags || input.readUInt16LE(local + 8) !== method ||
        input.readUInt16LE(local + 26) !== nameLength) malformed();
    const nameBytes = input.subarray(cursor + 46, cursor + 46 + nameLength);
    const name = nameBytes.toString('utf8');
    const normalized = name.replace(/\/$/, '').toLowerCase();
    if (!partName(name) || partNames.has(normalized) ||
        !input.subarray(local + 30, local + 30 + nameLength).equals(nameBytes)) malformed();
    partNames.add(normalized);
    const start = local + 30 + nameLength + input.readUInt16LE(local + 28);
    if (start + compressed > centralStart) malformed();
    if (expanded > MAX_PART_BYTES || total + expanded > MAX_EXPANDED_BYTES) expandedTooLarge();
    const data = input.subarray(start, start + compressed);
    let part: Buffer;
    try {
      // Do not trust the archive's size until actual inflation is also bounded.
      part = method === 0 ? data : inflateRawSync(data, { maxOutputLength: Math.max(1, expanded) });
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ERR_BUFFER_TOO_LARGE') expandedTooLarge();
      return malformed();
    }
    if (part.byteLength !== expanded || (name.endsWith('/') && expanded !== 0)) malformed();
    total += part.byteLength;
    if (!name.endsWith('/')) parts[name] = part;
    cursor = next;
  }
  if (cursor !== end || !parts['word/document.xml'] || !parts['[Content_Types].xml']) malformed();
  return Buffer.from(zipSync(parts, { level: 0 }));
}
