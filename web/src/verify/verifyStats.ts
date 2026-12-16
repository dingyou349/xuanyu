/**
 * Display Effect Sizes & Confidence Intervals for 「验证」
 * Faithful TypeScript port of XingQue v3.16.0 `verifyStats.js`.
 *
 * Includes Katz 95% Risk Ratio CI, Mantel–Haenszel stratified RR + Greenland–Robins CI,
 * Hypergeometric exact null distribution & acceptance band, Acklam normal quantile &
 * prospective sample size, zero-count Rule-of-Three upper 95% bound, and exact inverted
 * binomial Clopper–Pearson / Sterne intervals via regularized incomplete beta function.
 */
import type { Alternative } from "./verifyKernel";

const Z95 = 1.959963984540054;
const { log: mLog, exp: mExp, abs: mAbs, floor: mFloor, min: mMin, max: mMax, sin: mSin, PI: M_PI } = Math;

export type RiskRatioResult =
  | { estimable: false; reason: "group" | "no-events"; n: number }
  | { estimable: true; rr: number; lo: number; hi: number; corrected: boolean; n: number };

export function riskRatio(a: number, b: number, c: number, d: number): RiskRatioResult {
  const n1 = a + b;
  const n0 = c + d;
  if (!n1 || !n0) return { estimable: false, reason: "group", n: n1 + n0 };
  if (!a && !c) return { estimable: false, reason: "no-events", n: n1 + n0 };
  const corrected = !a || !c;
  const A = corrected ? a + 0.5 : a;
  const B = corrected ? b + 0.5 : b;
  const C = corrected ? c + 0.5 : c;
  const D = corrected ? d + 0.5 : d;
  const rr = (A / (A + B)) / (C / (C + D));
  const se = Math.sqrt(Math.max(0, 1 / A - 1 / (A + B) + 1 / C - 1 / (C + D)));
  return {
    estimable: true,
    rr,
    lo: Math.exp(Math.log(rr) - Z95 * se),
    hi: Math.exp(Math.log(rr) + Z95 * se),
    corrected,
    n: n1 + n0,
  };
}

export type MantelHaenszelResult =
  | { estimable: false; strata: number; n: number }
  | { estimable: true; rr: number; lo: number; hi: number; strata: number; n: number };

export function mantelHaenszelRR(strata: ReadonlyArray<[number, number, number, number]>): MantelHaenszelResult {
  let num = 0, den = 0, v = 0, used = 0, n = 0;
  for (const [a, b, c, d] of strata || []) {
    const n1 = a + b;
    const n0 = c + d;
    const t = n1 + n0;
    if (!n1 || !n0 || t < 2) continue;
    used += 1;
    n += t;
    num += (a * n0) / t;
    den += (c * n1) / t;
    v += (n1 * n0 * (a + c) - a * c * t) / (t * t);
  }
  if (!used || num <= 0 || den <= 0) return { estimable: false, strata: used, n };
  const rr = num / den;
  const se = Math.sqrt(Math.max(0, v / (num * den)));
  return { estimable: true, rr, lo: Math.exp(Math.log(rr) - Z95 * se), hi: Math.exp(Math.log(rr) + Z95 * se), strata: used, n };
}

export interface HypergeometricNullResult {
  n1: number;
  mean: number;
  q025: number;
  q975: number;
  actual: number;
  rateActual: number;
  rateMean: number;
  rate025: number;
  rate975: number;
  pmf: Array<{ k: number; p: number }>;
}

function hypergeometricNull(a: number, b: number, c: number, d: number): HypergeometricNullResult | null {
  const n1 = a + b;
  const n0 = c + d;
  const m = a + c;
  const n = n1 + n0;
  if (!n1 || !n0 || !m || m === n) return null;
  const lo = Math.max(0, m - n0);
  const hi = Math.min(n1, m);
  const lf = new Array<number>(n + 1);
  lf[0] = 0;
  for (let i = 1; i <= n; i += 1) lf[i] = lf[i - 1] + Math.log(i);
  const lc = (N: number, K: number) => lf[N] - lf[K] - lf[N - K];
  const total = lc(n, m);
  const pmf: Array<{ k: number; p: number }> = [];
  for (let k = lo; k <= hi; k += 1) pmf.push({ k, p: Math.exp(lc(n1, k) + lc(n0, m - k) - total) });
  let acc = 0, q025 = lo, q975 = hi, f025 = false, f975 = false;
  for (const x of pmf) {
    acc += x.p;
    if (!f025 && acc >= 0.025) { q025 = x.k; f025 = true; }
    if (!f975 && acc >= 0.975) { q975 = x.k; f975 = true; }
  }
  const mean = (n1 * m) / n;
  return { n1, mean, q025, q975, actual: a, rateActual: a / n1, rateMean: mean / n1, rate025: q025 / n1, rate975: q975 / n1, pmf };
}

export interface NullAcceptanceBand {
  loK: number;
  hiK: number;
  rateLo: number;
  rateHi: number;
  level: number;
  n1: number;
  actual: number;
  outside: boolean;
}

export function nullAcceptance(
  a: number,
  b: number,
  c: number,
  d: number,
  alternative: Alternative,
  threshold: number | string,
): NullAcceptanceBand | null {
  const nd = hypergeometricNull(a, b, c, d);
  const thr = Number(threshold);
  if (!nd || !(thr > 0 && thr < 1)) return null;
  const { pmf } = nd;
  const right = new Array<number>(pmf.length);
  const left = new Array<number>(pmf.length);
  let acc = 0;
  for (let i = pmf.length - 1; i >= 0; i -= 1) { acc += pmf[i].p; right[i] = acc; }
  acc = 0;
  for (let i = 0; i < pmf.length; i += 1) { acc += pmf[i].p; left[i] = acc; }
  const two = (i: number) => {
    const lim = pmf[i].p * (1 + 1e-7);
    let s = 0;
    for (const x of pmf) if (x.p <= lim) s += x.p;
    return s;
  };
  const pOf = (i: number) => (alternative === "greater" ? right[i] : alternative === "less" ? left[i] : two(i));
  let lo = -1, hi = -1;
  for (let i = 0; i < pmf.length; i += 1) {
    if (pOf(i) > thr) {
      if (lo < 0) lo = i;
      hi = i;
    }
  }
  if (lo < 0) return null;
  return {
    loK: pmf[lo].k,
    hiK: pmf[hi].k,
    rateLo: pmf[lo].k / nd.n1,
    rateHi: pmf[hi].k / nd.n1,
    level: 1 - thr,
    n1: nd.n1,
    actual: a,
    outside: a < pmf[lo].k || a > pmf[hi].k,
  };
}

export function levelText(level: number): string {
  const v = Number(level);
  return Number.isFinite(v) ? `${Number((v * 100).toPrecision(4))}%` : "—";
}

export function zeroCountUpper95(n: number): number {
  return n > 0 ? 1 - Math.pow(0.05, 1 / n) : 1;
}

function normalQuantile(p: number): number {
  if (!(p > 0 && p < 1)) return NaN;
  const a = [-3.969683028665376e1, 2.209460984245205e2, -2.759285104469687e2, 1.38357751867269e2, -3.066479806614716e1, 2.506628277459239];
  const b = [-5.447609879822406e1, 1.615858368580409e2, -1.556989798598866e2, 6.680131188771972e1, -1.328068155288572e1];
  const c = [-7.784894002430293e-3, -3.223964580411365e-1, -2.400758277161838, -2.549732539343734, 4.374664141464968, 2.938163982698783];
  const d = [7.784695709041462e-3, 3.224671290700398e-1, 2.445134137142996, 3.754408661907416];
  const lo = 0.02425;
  const hi = 1 - lo;
  if (p < lo) {
    const q = Math.sqrt(-2 * Math.log(p));
    return (((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) / ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1);
  }
  if (p > hi) {
    const q = Math.sqrt(-2 * Math.log(1 - p));
    return -(((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) / ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1);
  }
  const q = p - 0.5;
  const r = q * q;
  return (((((a[0] * r + a[1]) * r + a[2]) * r + a[3]) * r + a[4]) * r + a[5]) * q / (((((b[0] * r + b[1]) * r + b[2]) * r + b[3]) * r + b[4]) * r + 1);
}

export function twoProportionSampleSize(
  p1: number,
  p0: number,
  alpha: number | string,
  alternative: Alternative,
  power = 0.8,
): number | null {
  if (!(p1 >= 0 && p1 <= 1 && p0 >= 0 && p0 <= 1) || p1 === p0) return null;
  const a = Number(alpha) > 0 ? Number(alpha) : 0.01;
  const za = normalQuantile(1 - (alternative === "two-sided" ? a / 2 : a));
  const zb = normalQuantile(power);
  const pbar = (p1 + p0) / 2;
  const num = za * Math.sqrt(2 * pbar * (1 - pbar)) + zb * Math.sqrt(p1 * (1 - p1) + p0 * (1 - p0));
  const n = Math.ceil((num * num) / ((p1 - p0) * (p1 - p0)));
  return Number.isFinite(n) && n > 0 ? n : null;
}

const LN_FACT = [0];
function lnFact(n: number): number {
  for (let i = LN_FACT.length; i <= n; i += 1) LN_FACT[i] = LN_FACT[i - 1] + mLog(i);
  return LN_FACT[n];
}

function lnGamma(z: number): number {
  const g = [676.5203681218851, -1259.1392167224028, 771.3234287776531, -176.6150291621406, 12.507343278686905, -0.13857109526572012, 9.984369578019572e-6, 1.5056327351493116e-7];
  if (z < 0.5) return mLog(M_PI / mSin(M_PI * z)) - lnGamma(1 - z);
  let x = 0.9999999999998099;
  const zz = z - 1;
  for (let i = 0; i < 8; i += 1) x += g[i] / (zz + i + 1);
  const t = zz + 7.5;
  return 0.5 * mLog(2 * M_PI) + (zz + 0.5) * mLog(t) - t + mLog(x);
}

function betaCf(a: number, b: number, x: number): number {
  const TINY = 1e-300;
  let c = 1;
  let d = 1 - ((a + b) * x) / (a + 1);
  if (mAbs(d) < TINY) d = TINY;
  d = 1 / d;
  let h = d;
  for (let m = 1; m <= 500; m += 1) {
    const m2 = 2 * m;
    let aa = (m * (b - m) * x) / ((a + m2 - 1) * (a + m2));
    d = 1 + aa * d; if (mAbs(d) < TINY) d = TINY;
    c = 1 + aa / c; if (mAbs(c) < TINY) c = TINY;
    d = 1 / d; h *= d * c;
    aa = (-(a + m) * (a + b + m) * x) / ((a + m2) * (a + m2 + 1));
    d = 1 + aa * d; if (mAbs(d) < TINY) d = TINY;
    c = 1 + aa / c; if (mAbs(c) < TINY) c = TINY;
    d = 1 / d;
    const del = d * c;
    h *= del;
    if (mAbs(del - 1) < 1e-15) break;
  }
  return h;
}

function ibeta(a: number, b: number, x: number): number {
  if (x <= 0) return 0;
  if (x >= 1) return 1;
  const lbt = lnGamma(a + b) - lnGamma(a) - lnGamma(b) + a * mLog(x) + b * mLog(1 - x);
  return x < (a + 1) / (a + b + 2) ? (mExp(lbt) * betaCf(a, b, x)) / a : 1 - (mExp(lbt) * betaCf(b, a, 1 - x)) / b;
}

const binomUpper = (k: number, n: number, p: number) => (k <= 0 ? 1 : k > n ? 0 : ibeta(k, n - k + 1, p));
const binomLower = (k: number, n: number, p: number) => (k >= n ? 1 : k < 0 ? 0 : 1 - ibeta(k + 1, n - k, p));
const lnPmf = (x: number, n: number, p: number) => lnFact(n) - lnFact(x) - lnFact(n - x) + x * mLog(p) + (n - x) * mLog(1 - p);

function binomTwoSided(k: number, n: number, p: number): number {
  if (p <= 0) return k === 0 ? 1 : 0;
  if (p >= 1) return k === n ? 1 : 0;
  const lk = lnPmf(k, n, p) + 1e-9;
  const mode = mMin(n, mMax(0, mFloor((n + 1) * p)));
  if (k <= mode) {
    let lo = mMax(mode, k + 1);
    let hi = n + 1;
    while (lo < hi) {
      const m = (lo + hi) >> 1;
      if (lnPmf(m, n, p) <= lk) hi = m;
      else lo = m + 1;
    }
    return mMin(1, binomLower(k, n, p) + (lo <= n ? binomUpper(lo, n, p) : 0));
  }
  let lo = -1;
  let hi = mMin(mode, k - 1);
  while (lo < hi) {
    const m = (lo + hi + 1) >> 1;
    if (lnPmf(m, n, p) <= lk) lo = m;
    else hi = m - 1;
  }
  return mMin(1, binomUpper(k, n, p) + (lo >= 0 ? binomLower(lo, n, p) : 0));
}

function bisect(a: number, b: number, accept: (x: number) => boolean, wantAcceptAtB: boolean): number {
  let lo = a, hi = b;
  for (let i = 0; i < 64; i += 1) {
    const m = (lo + hi) / 2;
    if (accept(m) === wantAcceptAtB) hi = m;
    else lo = m;
  }
  return hi;
}

function outerEdge(from: number, to: number, accept: (x: number) => boolean): number {
  const STEPS = 48;
  let prev = from;
  if (accept(from)) return from;
  for (let i = 1; i <= STEPS; i += 1) {
    const x = from + ((to - from) * i) / STEPS;
    if (accept(x)) return from < to ? bisect(prev, x, accept, true) : bisect(x, prev, accept, false);
    prev = x;
  }
  return to;
}

export interface RateIntervalResult {
  lo: number;
  hi: number;
  level: number;
  tie: boolean;
  rate: number;
}

function settleInterval(
  iv: RateIntervalResult,
  alternative: Alternative,
  p0In: number | string,
  significant: boolean,
): RateIntervalResult {
  const p0 = Number(p0In);
  if (!iv || !Number.isFinite(p0)) return iv;
  const excluded = alternative === "greater" ? p0 < iv.lo : alternative === "less" ? p0 > iv.hi : p0 < iv.lo || p0 > iv.hi;
  if (excluded === significant) return iv;
  const lowSide = alternative === "greater" || (alternative === "two-sided" && p0 <= iv.rate);
  return { ...iv, tie: true, lo: lowSide ? p0 : iv.lo, hi: lowSide ? iv.hi : p0 };
}

export function rateInterval(
  k: number,
  n: number,
  alternative: Alternative,
  threshold: number | string,
  opts?: { p0: number | string; significant: boolean },
): RateIntervalResult | null {
  const a = Number(threshold);
  if (!(n > 0) || !Number.isInteger(k) || k < 0 || k > n || !(a > 0 && a < 1)) return null;
  const ph = k / n;
  let lo: number, hi: number, level: number;
  if (alternative === "two-sided") {
    const accept = (p: number) => binomTwoSided(k, n, p) > a;
    lo = k === 0 ? 0 : outerEdge(0, ph, accept);
    hi = k === n ? 1 : outerEdge(1, ph, accept);
    level = 1 - a;
  } else {
    lo = k === 0 ? 0 : bisect(0, ph, (p) => binomUpper(k, n, p) > a, true);
    hi = k === n ? 1 : 1 - bisect(0, 1 - ph, (q) => binomLower(k, n, 1 - q) > a, true);
    level = mMax(0, 1 - 2 * a);
  }
  const iv: RateIntervalResult = { lo, hi, level, tie: false, rate: ph };
  return opts && typeof opts.significant === "boolean" ? settleInterval(iv, alternative, opts.p0, opts.significant) : iv;
}

/** Exact two-sided Clopper–Pearson 95% CI (for Case Outcome hit-rate analytics). */
export function clopperPearson95(k: number, n: number): { rate: number; lo: number; hi: number } | null {
  const iv = rateInterval(k, n, "greater", 0.025);
  return iv ? { rate: iv.rate, lo: iv.lo, hi: iv.hi } : null;
}

export function pctNear(x: number, ref?: number): string {
  if (!Number.isFinite(x)) return "—";
  for (let d = 1; d <= 4; d += 1) {
    if (ref === undefined || !Number.isFinite(ref) || (x * 100).toFixed(d) !== (ref * 100).toFixed(d)) {
      return `${(x * 100).toFixed(d)}%`;
    }
  }
  return `${(x * 100).toFixed(4)}%`;
}
