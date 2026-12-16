import {
  OP_END,
  OP_COPY,
  OP_ADD,
  OP_INSERT,
  encodeBinaryDeltaInstructions,
} from "./binaryDeltaEncode.ts";

export {
  OP_END,
  OP_COPY,
  OP_ADD,
  OP_INSERT,
  encodeBinaryDeltaInstructions,
};

export const BINARY_DELTA_MAGIC = "XYD1";
export const BINARY_DELTA_HEADER_BYTES = 80;
export const BINARY_DELTA_FLAG_GZIP = 1;
export const MAX_BINARY_DELTA_TARGET_BYTES = 256 * 1024 * 1024;

export interface BinaryDeltaHeader {
  flags: number;
  baseSize: number;
  targetSize: number;
  baseSha256: string;
  targetSha256: string;
}

export interface ApplyBinaryDeltaOptions {
  expectedBaseSha256?: string;
  expectedTargetSha256?: string;
  expectedTargetSize?: number;
}

function bytesToHex(bytes: Uint8Array): string {
  let out = "";
  for (let i = 0; i < bytes.length; i++) {
    out += bytes[i]!.toString(16).padStart(2, "0");
  }
  return out;
}

function hexToBytes(hex: string): Uint8Array {
  if (!/^[a-f0-9]{64}$/i.test(hex)) {
    throw new Error("增量补丁摘要格式无效");
  }
  const out = new Uint8Array(32);
  for (let i = 0; i < 32; i++) {
    out[i] = Number.parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

export async function sha256Hex(bytes: Uint8Array<ArrayBufferLike>): Promise<string> {
  const normalized = bytes instanceof Uint8Array && bytes.buffer instanceof ArrayBuffer
    ? bytes as Uint8Array<ArrayBuffer>
    : new Uint8Array(bytes);
  const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", normalized));
  return bytesToHex(digest);
}

export function canApplyBinaryDelta(): boolean {
  return typeof DecompressionStream === "function";
}

export function parseBinaryDeltaHeader(patch: Uint8Array): BinaryDeltaHeader {
  if (patch.byteLength < BINARY_DELTA_HEADER_BYTES) {
    throw new Error("增量补丁文件不完整");
  }
  const magic = String.fromCharCode(patch[0]!, patch[1]!, patch[2]!, patch[3]!);
  if (magic !== BINARY_DELTA_MAGIC) {
    throw new Error("增量补丁格式标识无效");
  }
  const view = new DataView(patch.buffer, patch.byteOffset, BINARY_DELTA_HEADER_BYTES);
  const flags = view.getUint32(4, true);
  if ((flags & ~BINARY_DELTA_FLAG_GZIP) !== 0) {
    throw new Error("增量补丁包含不支持的标志位");
  }
  const baseSize = view.getUint32(8, true);
  const targetSize = view.getUint32(12, true);
  if (targetSize <= 0 || targetSize > MAX_BINARY_DELTA_TARGET_BYTES) {
    throw new Error("增量补丁目标文件大小超出允许范围");
  }
  const baseSha256 = bytesToHex(patch.subarray(16, 48));
  const targetSha256 = bytesToHex(patch.subarray(48, 80));
  return { flags, baseSize, targetSize, baseSha256, targetSha256 };
}

export function assembleBinaryDelta(
  baseSize: number,
  targetSize: number,
  baseSha256Hex: string,
  targetSha256Hex: string,
  compressedPayload: Uint8Array,
  flags = BINARY_DELTA_FLAG_GZIP,
): Uint8Array<ArrayBuffer> {
  const out = new Uint8Array(BINARY_DELTA_HEADER_BYTES + compressedPayload.byteLength);
  out[0] = BINARY_DELTA_MAGIC.charCodeAt(0);
  out[1] = BINARY_DELTA_MAGIC.charCodeAt(1);
  out[2] = BINARY_DELTA_MAGIC.charCodeAt(2);
  out[3] = BINARY_DELTA_MAGIC.charCodeAt(3);
  const view = new DataView(out.buffer, out.byteOffset, BINARY_DELTA_HEADER_BYTES);
  view.setUint32(4, flags >>> 0, true);
  view.setUint32(8, baseSize >>> 0, true);
  view.setUint32(12, targetSize >>> 0, true);
  out.set(hexToBytes(baseSha256Hex), 16);
  out.set(hexToBytes(targetSha256Hex), 48);
  out.set(compressedPayload, BINARY_DELTA_HEADER_BYTES);
  return out;
}

export async function createBinaryDelta(
  base: Uint8Array<ArrayBufferLike>,
  target: Uint8Array<ArrayBufferLike>,
  compress: (raw: Uint8Array) => Uint8Array | Promise<Uint8Array>,
): Promise<Uint8Array<ArrayBuffer>> {
  const [baseSha, targetSha] = await Promise.all([sha256Hex(base), sha256Hex(target)]);
  const rawInstructions = encodeBinaryDeltaInstructions(base, target);
  const payload = await compress(rawInstructions);
  return assembleBinaryDelta(base.byteLength, target.byteLength, baseSha, targetSha, payload, BINARY_DELTA_FLAG_GZIP);
}

async function gunzipBounded(compressed: Uint8Array, maxBytes: number): Promise<Uint8Array<ArrayBuffer>> {
  if (typeof DecompressionStream !== "function") {
    throw new Error("当前浏览器环境不支持增量解压");
  }
  const payloadCopy = new Uint8Array(compressed);
  const source = new ReadableStream<Uint8Array<ArrayBuffer>>({
    start(controller) {
      controller.enqueue(payloadCopy);
      controller.close();
    },
  });
  const reader = source.pipeThrough(new DecompressionStream("gzip")).getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    while (true) {
      const next = await reader.read();
      if (next.done) break;
      const chunk = next.value;
      total += chunk.byteLength;
      if (total > maxBytes) {
        throw new Error("增量补丁解压大小超出限制");
      }
      chunks.push(chunk);
    }
  } finally {
    await reader.cancel().catch(() => undefined);
    reader.releaseLock();
  }
  const combined = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    combined.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return combined;
}

class VarintReader {
  private pos = 0;
  private readonly data: Uint8Array;

  constructor(data: Uint8Array) {
    this.data = data;
  }

  get offset(): number {
    return this.pos;
  }

  readByte(): number {
    if (this.pos >= this.data.length) {
      throw new Error("增量补丁指令流意外结束");
    }
    return this.data[this.pos++]!;
  }

  readVarint(): number {
    let value = 0;
    let shift = 0;
    for (let i = 0; i < 5; i++) {
      const byte = this.readByte();
      value |= (byte & 0x7f) << shift;
      if ((byte & 0x80) === 0) return value >>> 0;
      shift += 7;
    }
    throw new Error("增量补丁数值编码无效");
  }

  slice(length: number): Uint8Array {
    if (length < 0 || this.pos + length > this.data.length) {
      throw new Error("增量补丁数据长度越界");
    }
    const view = this.data.subarray(this.pos, this.pos + length);
    this.pos += length;
    return view;
  }
}

export function decodeBinaryDeltaInstructions(
  base: Uint8Array<ArrayBufferLike>,
  instructions: Uint8Array,
  targetSize: number,
): Uint8Array<ArrayBuffer> {
  const reader = new VarintReader(instructions);
  const output = new Uint8Array(targetSize);
  let outCursor = 0;
  let sawEnd = false;

  while (reader.offset < instructions.length) {
    const op = reader.readByte();
    if (op === OP_END) {
      sawEnd = true;
      break;
    }
    if (op === OP_COPY) {
      const baseOffset = reader.readVarint();
      const length = reader.readVarint();
      if (length <= 0 || baseOffset + length > base.byteLength || outCursor + length > output.byteLength) {
        throw new Error("增量复制指令越界");
      }
      output.set(base.subarray(baseOffset, baseOffset + length), outCursor);
      outCursor += length;
      continue;
    }
    if (op === OP_ADD) {
      const baseOffset = reader.readVarint();
      const length = reader.readVarint();
      if (length <= 0 || baseOffset + length > base.byteLength || outCursor + length > output.byteLength) {
        throw new Error("增量差分指令越界");
      }
      const residuals = reader.slice(length);
      for (let i = 0; i < length; i++) {
        output[outCursor + i] = (base[baseOffset + i]! + residuals[i]!) & 0xff;
      }
      outCursor += length;
      continue;
    }
    if (op === OP_INSERT) {
      const length = reader.readVarint();
      if (length <= 0 || outCursor + length > output.byteLength) {
        throw new Error("增量插入指令越界");
      }
      const literals = reader.slice(length);
      output.set(literals, outCursor);
      outCursor += length;
      continue;
    }
    throw new Error(`未知增量指令 ${op}`);
  }

  if (!sawEnd || outCursor !== targetSize || reader.offset !== instructions.length) {
    throw new Error("增量补丁重构长度不匹配");
  }
  return output;
}

export async function applyBinaryDelta(
  base: Uint8Array<ArrayBufferLike>,
  patch: Uint8Array<ArrayBufferLike>,
  options?: ApplyBinaryDeltaOptions,
): Promise<Uint8Array<ArrayBuffer>> {
  const header = parseBinaryDeltaHeader(patch);
  if (base.byteLength !== header.baseSize) {
    throw new Error("增量基线文件大小不匹配");
  }
  if (options?.expectedBaseSha256 && header.baseSha256 !== options.expectedBaseSha256) {
    throw new Error("增量基线摘要与期望不符");
  }
  if (options?.expectedTargetSha256 && header.targetSha256 !== options.expectedTargetSha256) {
    throw new Error("增量目标摘要与期望不符");
  }
  if (options?.expectedTargetSize !== undefined && header.targetSize !== options.expectedTargetSize) {
    throw new Error("增量目标大小与期望不符");
  }
  const actualBaseSha = await sha256Hex(base);
  if (actualBaseSha !== header.baseSha256) {
    throw new Error("本地基线文件校验失败，无法应用增量补丁");
  }

  const rawPayload = patch.subarray(BINARY_DELTA_HEADER_BYTES);
  const maxDecompressed = Math.max(header.targetSize * 2 + 1024 * 1024, 4 * 1024 * 1024);
  const instructions = (header.flags & BINARY_DELTA_FLAG_GZIP) !== 0
    ? await gunzipBounded(rawPayload, maxDecompressed)
    : rawPayload;

  const output = decodeBinaryDeltaInstructions(base, instructions, header.targetSize);
  const actualTargetSha = await sha256Hex(output);
  if (actualTargetSha !== header.targetSha256) {
    throw new Error("增量补丁重构校验失败");
  }
  return output;
}
