/**
 * Exact BigInt arithmetic, canonical JSON SHA-256 fingerprinting,
 * exact Fisher / Binomial statistical tests, and multiple-testing corrections.
 */

export class VerifyError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "VerifyError";
  }
}

export function fail(msg: string): never {
  throw new VerifyError(msg);
}

/** BigInt integer exponentiation via exponentiation by squaring (avoids Math.pow transpilation issues). */
export function bpow(base: bigint, exp: number | bigint): bigint {
  let e = BigInt(exp);
  let b = base;
  let out = 1n;
  if (e < 0n) throw new RangeError("bpow: 负指数");
  while (e > 0n) {
    if (e & 1n) out *= b;
    b *= b;
    e >>= 1n;
  }
  return out;
}

// ───────────────────────── Canonical JSON & FIPS 180-4 SHA-256 ─────────────────────────

function canonical(v: unknown): string {
  if (v === null || v === undefined) return "null";
  if (typeof v === "number") {
    if (!Number.isFinite(v)) fail("指纹里出现了非有限数");
    return JSON.stringify(v);
  }
  if (typeof v === "boolean" || typeof v === "string") return JSON.stringify(v);
  if (typeof v === "bigint") return `"${v}n"`;
  if (Array.isArray(v)) return `[${v.map(canonical).join(",")}]`;
  if (typeof v === "object") {
    const obj = v as Record<string, unknown>;
    return `{${Object.keys(obj)
      .filter((k) => obj[k] !== undefined)
      .sort()
      .map((k) => `${JSON.stringify(k)}:${canonical(obj[k])}`)
      .join(",")}}`;
  }
  fail(`指纹里出现了不支持的类型 ${typeof v}`);
}

const SHA_K = [
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
  0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
  0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
  0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
  0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
  0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
  0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
];

function utf8Bytes(str: string): number[] {
  const out: number[] = [];
  for (let i = 0; i < str.length; i += 1) {
    let c = str.charCodeAt(i);
    const d = i + 1 < str.length ? str.charCodeAt(i + 1) : 0;
    if (c >= 0xd800 && c <= 0xdbff && d >= 0xdc00 && d <= 0xdfff) {
      c = 0x10000 + ((c - 0xd800) << 10) + (d - 0xdc00);
      i += 1;
    } else if (c >= 0xd800 && c <= 0xdfff) {
      c = 0xfffd;
    }
    if (c < 0x80) out.push(c);
    else if (c < 0x800) out.push(0xc0 | (c >> 6), 0x80 | (c & 63));
    else if (c < 0x10000) out.push(0xe0 | (c >> 12), 0x80 | ((c >> 6) & 63), 0x80 | (c & 63));
    else out.push(0xf0 | (c >> 18), 0x80 | ((c >> 12) & 63), 0x80 | ((c >> 6) & 63), 0x80 | (c & 63));
  }
  return out;
}

export function sha256(text: string): string {
  const bytes = utf8Bytes(`${text}`);
  const bitLen = bytes.length * 8;
  bytes.push(0x80);
  while (bytes.length % 64 !== 56) bytes.push(0);
  const hi = Math.floor(bitLen / 0x100000000);
  const lo = bitLen >>> 0;
  bytes.push(
    (hi >>> 24) & 255, (hi >>> 16) & 255, (hi >>> 8) & 255, hi & 255,
    (lo >>> 24) & 255, (lo >>> 16) & 255, (lo >>> 8) & 255, lo & 255,
  );
  const H = [0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19];
  const W = new Array<number>(64);
  const rotr = (x: number, n: number) => (x >>> n) | (x << (32 - n));
  for (let off = 0; off < bytes.length; off += 64) {
    for (let t = 0; t < 16; t += 1) {
      W[t] = ((bytes[off + t * 4] << 24) | (bytes[off + t * 4 + 1] << 16) | (bytes[off + t * 4 + 2] << 8) | bytes[off + t * 4 + 3]) | 0;
    }
    for (let t = 16; t < 64; t += 1) {
      const s0 = rotr(W[t - 15], 7) ^ rotr(W[t - 15], 18) ^ (W[t - 15] >>> 3);
      const s1 = rotr(W[t - 2], 17) ^ rotr(W[t - 2], 19) ^ (W[t - 2] >>> 10);
      W[t] = (W[t - 16] + s0 + W[t - 7] + s1) | 0;
    }
    let [a, b, c, d, e, f, g, h] = H;
    for (let t = 0; t < 64; t += 1) {
      const S1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25);
      const ch = (e & f) ^ (~e & g);
      const t1 = (h + S1 + ch + SHA_K[t] + W[t]) | 0;
      const S0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22);
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const t2 = (S0 + maj) | 0;
      h = g; g = f; f = e; e = (d + t1) | 0; d = c; c = b; b = a; a = (t1 + t2) | 0;
    }
    H[0] = (H[0] + a) | 0; H[1] = (H[1] + b) | 0; H[2] = (H[2] + c) | 0; H[3] = (H[3] + d) | 0;
    H[4] = (H[4] + e) | 0; H[5] = (H[5] + f) | 0; H[6] = (H[6] + g) | 0; H[7] = (H[7] + h) | 0;
  }
  return H.map((x) => (x >>> 0).toString(16).padStart(8, "0")).join("");
}

export const fingerprint = (v: unknown): string => sha256(canonical(v));

// ───────────────────────── Exact Rationals ─────────────────────────

export type Rational = [bigint, bigint];
export interface ExactProb {
  num: bigint;
  den: bigint;
}

const bigAbs = (x: bigint) => (x < 0n ? -x : x);

function gcd(a: bigint, b: bigint): bigint {
  a = bigAbs(a);
  b = bigAbs(b);
  while (b) [a, b] = [b, a % b];
  return a;
}

export function parseRational(text: string, what?: string): Rational {
  const s = `${text}`.trim();
  let m = /^(-?\d+)\/(\d+)$/.exec(s);
  let num: bigint;
  let den: bigint;
  if (m) {
    num = BigInt(m[1]);
    den = BigInt(m[2]);
  } else {
    m = /^(-?)(\d+)(?:\.(\d+))?$/.exec(s);
    if (!m) fail(`${what || "数值"}「${text}」要写成十进制小数或分数(如 0.01、1.2、1/20),并用字符串写,不要用科学计数法`);
    const frac = m[3] || "";
    num = BigInt(`${m[2]}${frac}`) * (m[1] ? -1n : 1n);
    den = bpow(10n, frac.length);
  }
  if (den === 0n) fail(`${what || "数值"}「${text}」分母为零`);
  const g = gcd(num, den) || 1n;
  return [num / g, den / g];
}

export function ratCmp(a: bigint, b: bigint, c: bigint, d: bigint): -1 | 0 | 1 {
  const x = a * d - c * b;
  return x < 0n ? -1 : x > 0n ? 1 : 0;
}

function ratToFixed(num: bigint, den: bigint, digits: number): string {
  if (den === 0n) return "无定义";
  const neg = (num < 0n) !== (den < 0n) && num !== 0n;
  num = bigAbs(num);
  den = bigAbs(den);
  const scale = bpow(10n, digits);
  const q = (num * scale * 2n + den) / (den * 2n);
  const s = q.toString().padStart(digits + 1, "0");
  const out = digits ? `${s.slice(0, -digits)}.${s.slice(-digits)}` : s;
  return neg && /[1-9]/.test(out) ? `-${out}` : out;
}

export function ratToSci(num: bigint, den: bigint, sig = 6): string {
  if (den === 0n) return "无定义";
  if (num === 0n) return "0";
  const neg = (num < 0n) !== (den < 0n);
  num = bigAbs(num);
  den = bigAbs(den);
  const n = sig || 6;
  let e = num.toString().length - den.toString().length;
  const ge = (ex: number) => (ex >= 0 ? num >= den * bpow(10n, ex) : num * bpow(10n, -ex) >= den);
  if (!ge(e)) e -= 1;
  const shift = n - 1 - e;
  let mant =
    shift >= 0
      ? (num * bpow(10n, shift) * 2n + den) / (den * 2n)
      : (num * 2n + den * bpow(10n, -shift)) / (den * bpow(10n, -shift) * 2n);
  if (mant.toString().length > n) {
    mant /= 10n;
    e += 1;
  }
  const digits = mant.toString();
  const body = digits.length > 1 ? `${digits[0]}.${digits.slice(1)}` : digits;
  return `${neg ? "-" : ""}${body}e${e >= 0 ? "+" : "-"}${`${Math.abs(e)}`.padStart(2, "0")}`;
}

export function ratToText(num: bigint, den: bigint): string {
  if (den === 0n) return "无定义";
  if (num === 0n) return "0";
  const a = bigAbs(num);
  const b = bigAbs(den);
  if (a * 10000n < b || a > b * 1000000000n) return ratToSci(num, den, 6);
  return ratToFixed(num, den, 6);
}

// ───────────────────────── Exact Statistical Tests ─────────────────────────

export type Alternative = "greater" | "less" | "two-sided";
export type CorrectionMethod = "none" | "bonferroni" | "holm";
export type StatementKind = "implication" | "association" | "rate";
export type VerdictCode = "holds" | "refuted" | "not_supported" | "insufficient";

function binomial(n: number, k: number): bigint {
  if (k < 0 || k > n) return 0n;
  k = Math.min(k, n - k);
  let c = 1n;
  for (let i = 1; i <= k; i += 1) c = (c * BigInt(n - k + i)) / BigInt(i);
  return c;
}

export function fisherExact(a: number, b: number, c: number, d: number, alternative: Alternative): ExactProb {
  for (const x of [a, b, c, d]) {
    if (!Number.isInteger(x) || x < 0) fail("四格表的格子要非负整数");
  }
  const row1 = a + b;
  const col1 = a + c;
  const n = a + b + c + d;
  const lo = Math.max(0, col1 - (n - row1));
  const hi = Math.min(row1, col1);
  const den = binomial(n, col1);
  if (den === 0n || n === 0) return { num: 1n, den: 1n };
  let w = binomial(row1, lo) * binomial(n - row1, col1 - lo);
  let wObs: bigint | null = null;
  const ws: bigint[] = [];
  for (let x = lo; x <= hi; x += 1) {
    ws.push(w);
    if (x === a) wObs = w;
    if (x < hi) {
      w = (w * BigInt(row1 - x) * BigInt(col1 - x)) / (BigInt(x + 1) * BigInt(n - row1 - col1 + x + 1));
    }
  }
  if (wObs === null) fail("四格表与边际和不一致");
  let num = 0n;
  for (let i = 0; i < ws.length; i += 1) {
    const x = lo + i;
    const take = alternative === "greater" ? x >= a : alternative === "less" ? x <= a : ws[i] <= wObs;
    if (take) num += ws[i];
  }
  const g = gcd(num, den) || 1n;
  return { num: num / g, den: den / g };
}

export function binomialExact(k: number, n: number, r: bigint, s: bigint, alternative: Alternative): ExactProb {
  if (!Number.isInteger(k) || !Number.isInteger(n) || k < 0 || k > n) fail("二项检验的计数不对");
  if (r < 0n || r > s || s <= 0n) fail("原假设比例要在 0 与 1 之间");
  const q = s - r;
  const den = bpow(s, n);
  const up = (w: bigint, x: number) => (w * BigInt(n - x) * r) / (BigInt(x + 1) * q);
  const down = (w: bigint, x: number) => (w * BigInt(x) * q) / (BigInt(n - x + 1) * r);
  let num = 0n;
  if (r === 0n) {
    num = alternative === "less" ? den : k === 0 ? den : 0n;
  } else if (q === 0n) {
    num = alternative === "greater" ? den : k === n ? den : 0n;
  } else if (alternative === "less") {
    let w = bpow(q, n);
    for (let x = 0; x <= k; x += 1) {
      num += w;
      if (x < k) w = up(w, x);
    }
  } else if (alternative === "greater") {
    let w = bpow(r, n);
    for (let x = n; x >= k; x -= 1) {
      num += w;
      if (x > k) w = down(w, x);
    }
  } else {
    let w = bpow(q, n);
    for (let x = 0; x < k; x += 1) w = up(w, x);
    const wObs = w;
    w = bpow(q, n);
    for (let x = 0; x <= n; x += 1) {
      if (w <= wObs) num += w;
      if (x < n) w = up(w, x);
    }
  }
  const g = gcd(num, den) || 1n;
  return { num: num / g, den: den / g };
}

export function applyCorrection(
  tests: ReadonlyArray<{ p: ExactProb; alpha: Rational }>,
  method: CorrectionMethod,
  total?: number,
): Array<{ threshold: Rational; significant: boolean }> {
  const m = total === undefined ? tests.length : Math.max(tests.length, total);
  if (method === "none" || m === 0) {
    return tests.map((t) => ({ threshold: t.alpha, significant: ratCmp(t.p.num, t.p.den, t.alpha[0], t.alpha[1]) <= 0 }));
  }
  if (method === "bonferroni") {
    return tests.map((t) => {
      const th: Rational = [t.alpha[0], t.alpha[1] * BigInt(m)];
      return { threshold: th, significant: ratCmp(t.p.num, t.p.den, th[0], th[1]) <= 0 };
    });
  }
  if (method === "holm") {
    const order = tests
      .map((_, i) => i)
      .sort((i, j) => ratCmp(tests[i].p.num, tests[i].p.den, tests[j].p.num, tests[j].p.den) || i - j);
    const out = new Array<{ threshold: Rational; significant: boolean }>(tests.length);
    let stopped = false;
    order.forEach((idx, rank) => {
      const t = tests[idx];
      const th: Rational = [t.alpha[0], t.alpha[1] * BigInt(m - rank)];
      const sig = !stopped && ratCmp(t.p.num, t.p.den, th[0], th[1]) <= 0;
      if (!sig) stopped = true;
      out[idx] = { threshold: th, significant: sig };
    });
    return out;
  }
  fail(`correction 只认 none / bonferroni / holm(这里是「${method}」)`);
}
