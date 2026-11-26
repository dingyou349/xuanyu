/** System randomness and replay records for random casts. */
const ENTROPY_SEED_PREFIX = "tr1-";
const ENTROPY_SEED_PATTERN = /^tr1-[0-9a-f]+$/i;
const UINT32_SPAN = 2 ** 32;

export const TAROT_ENTROPY_BYTES = 1344;
export const GEOMANCY_ENTROPY_BYTES = 192;
export const WUZHAO_ENTROPY_BYTES = 64;
export const MANTIC_ENTROPY_BYTES = 32;
export const LINGQI_ENTROPY_BYTES = 2;

function systemRandom() {
  const crypto = globalThis.crypto;
  if (typeof crypto?.getRandomValues !== "function") {
    throw new Error("本机环境没有系统随机源，无法随机起卦");
  }
  return crypto;
}

/** Sample uniformly from [0, limit), discarding the incomplete interval. */
export function randomInt(limit: number): number {
  if (!Number.isInteger(limit) || limit < 1 || limit > UINT32_SPAN) {
    throw new RangeError("随机数上限须为 1 到 2³² 之间的整数");
  }
  if (limit === 1) return 0;
  const cutoff = UINT32_SPAN - (UINT32_SPAN % limit);
  const crypto = systemRandom();
  const word = new Uint32Array(1);
  do {
    crypto.getRandomValues(word);
  } while (word[0] >= cutoff);
  return word[0] % limit;
}

export function randomBit(): number {
  return randomInt(2);
}

export function newEntropySeed(byteCount: number): string {
  if (!Number.isInteger(byteCount) || byteCount < 1 || byteCount > 65536) {
    throw new RangeError("随机记录须为 1 至 65536 字节");
  }
  const bytes = systemRandom().getRandomValues(new Uint8Array(byteCount));
  return ENTROPY_SEED_PREFIX + Array.from(bytes, byte => byte.toString(16).padStart(2, "0")).join("");
}

export function isEntropySeed(seed: unknown): seed is string {
  return typeof seed === "string" && seed.length % 2 === 0 && ENTROPY_SEED_PATTERN.test(seed);
}

export function parseCastSeed(value: unknown, max: number): number | string | null {
  const text = typeof value === "string" ? value.trim() : "";
  if (isEntropySeed(text)) return text;
  const number = typeof value === "number" ? value : /^\d+$/.test(text) ? Number(text) : NaN;
  return Number.isSafeInteger(number) && number >= 0 && number <= max ? number : null;
}

export function seedDisplayText(seed: string | number | null | undefined): string {
  if (!isEntropySeed(seed)) return seed == null ? "" : String(seed);
  const hex = seed.slice(ENTROPY_SEED_PREFIX.length).toLowerCase();
  return hex.length <= 16 ? `真随机 ${hex}` : `真随机 ${hex.slice(0, 8)}…`;
}
