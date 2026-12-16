export const OP_END = 0;
export const OP_COPY = 1;
export const OP_ADD = 2;
export const OP_INSERT = 3;

const ANCHOR_BYTES = 12;
const RELOC_WINDOW = 16;
const RELOC_MIN_MATCHES = 8;

class ByteWriter {
  private buf: Uint8Array;
  private len = 0;

  constructor(initialCapacity = 1024) {
    this.buf = new Uint8Array(Math.max(256, initialCapacity));
  }

  private ensure(extra: number): void {
    const needed = this.len + extra;
    if (needed <= this.buf.length) return;
    let nextCap = this.buf.length * 2;
    while (nextCap < needed) nextCap *= 2;
    const next = new Uint8Array(nextCap);
    next.set(this.buf.subarray(0, this.len));
    this.buf = next;
  }

  pushByte(value: number): void {
    this.ensure(1);
    this.buf[this.len++] = value & 0xff;
  }

  pushVarint(value: number): void {
    let v = value >>> 0;
    while (v >= 0x80) {
      this.pushByte((v & 0x7f) | 0x80);
      v >>>= 7;
    }
    this.pushByte(v);
  }

  pushBytes(source: Uint8Array, start: number, end: number): void {
    const count = end - start;
    if (count <= 0) return;
    this.ensure(count);
    this.buf.set(source.subarray(start, end), this.len);
    this.len += count;
  }

  pushDiffBytes(base: Uint8Array, baseStart: number, target: Uint8Array, targetStart: number, count: number): void {
    if (count <= 0) return;
    this.ensure(count);
    for (let i = 0; i < count; i++) {
      this.buf[this.len++] = (target[targetStart + i]! - base[baseStart + i]!) & 0xff;
    }
  }

  toUint8Array(): Uint8Array<ArrayBuffer> {
    return this.buf.slice(0, this.len);
  }
}

function hashAnchor(bytes: Uint8Array, offset: number): number {
  let h = 2166136261;
  for (let i = 0; i < ANCHOR_BYTES; i++) {
    h ^= bytes[offset + i]!;
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function matchesAt(a: Uint8Array, aOff: number, b: Uint8Array, bOff: number, count: number): boolean {
  for (let i = 0; i < count; i++) {
    if (a[aOff + i] !== b[bOff + i]) return false;
  }
  return true;
}

function chooseIndexLayout(baseLength: number): { stride: number; slots: number } {
  const stride = baseLength > 8_000_000 ? 16 : baseLength > 1_000_000 ? 4 : 1;
  const approxEntries = Math.max(16, Math.ceil(baseLength / stride));
  let slots = 64;
  const maxSlots = 1 << 21;
  while (slots < approxEntries * 2 && slots < maxSlots) {
    slots <<= 1;
  }
  return { stride, slots };
}

function buildBaseIndex(base: Uint8Array): { stride: number; mask: number; table: Int32Array } {
  const { stride, slots } = chooseIndexLayout(base.length);
  const table = new Int32Array(slots);
  const mask = slots - 1;
  const limit = base.length - ANCHOR_BYTES;
  for (let pos = 0; pos <= limit; pos += stride) {
    const hash = hashAnchor(base, pos);
    let slot = hash & mask;
    for (let probe = 0; probe < 4; probe++) {
      if (table[slot] === 0) {
        table[slot] = pos + 1;
        break;
      }
      slot = (slot + 1) & mask;
    }
  }
  return { stride, mask, table };
}

/**
 * Encode target into COPY / ADD / INSERT / END instructions against base.
 */
export function encodeBinaryDeltaInstructions(base: Uint8Array, target: Uint8Array): Uint8Array<ArrayBuffer> {
  const writer = new ByteWriter(Math.min(Math.max(1024, Math.ceil(target.length / 4)), 8 * 1024 * 1024));
  if (base.length < ANCHOR_BYTES || target.length < ANCHOR_BYTES) {
    if (target.length > 0) {
      writer.pushByte(OP_INSERT);
      writer.pushVarint(target.length);
      writer.pushBytes(target, 0, target.length);
    }
    writer.pushByte(OP_END);
    return writer.toUint8Array();
  }

  const { stride, mask, table } = buildBaseIndex(base);
  const baseLimit = base.length - ANCHOR_BYTES;
  const targetLimit = target.length - ANCHOR_BYTES;

  let pendingStart = 0;
  let targetPos = 0;
  let expectedBasePos = 0;

  while (targetPos <= targetLimit) {
    let bestBase = -1;

    if (expectedBasePos >= 0 && expectedBasePos <= baseLimit && matchesAt(base, expectedBasePos, target, targetPos, ANCHOR_BYTES)) {
      bestBase = expectedBasePos;
    } else if (stride > 1) {
      const maxShift = Math.min(stride, 8);
      for (let shift = -maxShift; shift <= maxShift; shift++) {
        const probeBase = expectedBasePos + shift;
        if (probeBase >= 0 && probeBase <= baseLimit && matchesAt(base, probeBase, target, targetPos, ANCHOR_BYTES)) {
          bestBase = probeBase;
          break;
        }
      }
    }

    if (bestBase === -1) {
      const hash = hashAnchor(target, targetPos);
      let slot = hash & mask;
      for (let probe = 0; probe < 4; probe++) {
        const stored = table[slot]!;
        if (stored === 0) break;
        const candidate = stored - 1;
        if (matchesAt(base, candidate, target, targetPos, ANCHOR_BYTES)) {
          bestBase = candidate;
          break;
        }
        slot = (slot + 1) & mask;
      }
    }

    if (bestBase === -1) {
      targetPos += 1;
      expectedBasePos += 1;
      continue;
    }

    let matchTargetStart = targetPos;
    let matchBaseStart = bestBase;
    while (
      matchTargetStart > pendingStart &&
      matchBaseStart > 0 &&
      target[matchTargetStart - 1] === base[matchBaseStart - 1]
    ) {
      matchTargetStart--;
      matchBaseStart--;
    }

    if (matchTargetStart > pendingStart) {
      const insertLen = matchTargetStart - pendingStart;
      writer.pushByte(OP_INSERT);
      writer.pushVarint(insertLen);
      writer.pushBytes(target, pendingStart, matchTargetStart);
    }

    let matchTargetEnd = targetPos + ANCHOR_BYTES;
    let matchBaseEnd = bestBase + ANCHOR_BYTES;
    let usedAdd = false;

    while (matchTargetEnd < target.length && matchBaseEnd < base.length) {
      if (target[matchTargetEnd] === base[matchBaseEnd]) {
        matchTargetEnd++;
        matchBaseEnd++;
        continue;
      }
      // Keep OP_COPY pure unless we're in a tight relocated span (<= 64 bytes total),
      // so occasional 1-byte edits don't inflate raw instructions into tens of KB.
      if (matchTargetEnd - matchTargetStart > 64 && !usedAdd) break;
      if (usedAdd && matchTargetEnd - matchTargetStart >= 128) break;
      const maxProbe = Math.min(RELOC_WINDOW, target.length - matchTargetEnd, base.length - matchBaseEnd);
      if (maxProbe < 4) break;
      let alignedMatches = 0;
      let trailingZeroRun = 0;
      for (let k = 0; k < maxProbe; k++) {
        if (target[matchTargetEnd + k] === base[matchBaseEnd + k]) {
          alignedMatches++;
          trailingZeroRun++;
        } else {
          trailingZeroRun = 0;
        }
      }
      if (alignedMatches >= RELOC_MIN_MATCHES || (maxProbe >= 6 && trailingZeroRun >= 4)) {
        usedAdd = true;
        let lastEqual = 0;
        for (let k = maxProbe - 1; k >= 0; k--) {
          if (target[matchTargetEnd + k] === base[matchBaseEnd + k]) {
            lastEqual = k + 1;
            break;
          }
        }
        if (lastEqual <= 0) break;
        matchTargetEnd += lastEqual;
        matchBaseEnd += lastEqual;
      } else {
        break;
      }
    }

    const totalLen = matchTargetEnd - matchTargetStart;
    if (usedAdd) {
      writer.pushByte(OP_ADD);
      writer.pushVarint(matchBaseStart);
      writer.pushVarint(totalLen);
      writer.pushDiffBytes(base, matchBaseStart, target, matchTargetStart, totalLen);
    } else {
      writer.pushByte(OP_COPY);
      writer.pushVarint(matchBaseStart);
      writer.pushVarint(totalLen);
    }

    pendingStart = matchTargetEnd;
    targetPos = matchTargetEnd;
    expectedBasePos = matchBaseEnd;
  }

  if (pendingStart < target.length) {
    const tailLen = target.length - pendingStart;
    writer.pushByte(OP_INSERT);
    writer.pushVarint(tailLen);
    writer.pushBytes(target, pendingStart, target.length);
  }
  writer.pushByte(OP_END);
  return writer.toUint8Array();
}
