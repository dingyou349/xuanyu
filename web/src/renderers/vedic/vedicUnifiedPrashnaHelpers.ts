import { asRecord, asRecordArray } from './vedicTypes';

export type PrashnaSchool = "kp" | "parashari" | "tajika";

export type UnifiedPrashnaResult = {
  available: true;
  questionTime: string;
  matter: string;
  schools: string[];
  kp?: {
    available: boolean;
    reason?: string;
    number?: number;
    judgement?: { verdict?: string; chain?: string[] };
    timingWindows?: Array<{ lord: string; score: number; start: string; end: string }>;
    [key: string]: unknown;
  };
  parashari?: {
    available: boolean;
    lagna?: { sign: string; signLabel: string };
    moon?: { nakshatra?: { name: string; [key: string]: unknown }; tithi?: { name: string } };
    taraBala?: { label: string } | null;
    chandraBala?: { house: number } | null;
    [key: string]: unknown;
  };
  tajika?: {
    available: boolean;
    lagnaLord?: string;
    karyaLord?: string;
    ithasala?: { type: string | null; aspect: string } | null;
    saham?: { key: string; lon: number | null } | null;
    [key: string]: unknown;
  };
  [key: string]: unknown;
};

export type UnifiedPrashnaEnvelope = {
  ResultCode: number;
  Result: UnifiedPrashnaResult | null;
  completePrashnaAvailable: boolean;
};

/* ── 三段式（segment / judge / timing）与年盘的响应形状 ─────────────────────────────
 * 端点口径见 web/src-tauri/src/lib.rs：814（segment）/820（judge）/826（timing）/837（india/tajaka）。
 * 所有字段一律可选：缺字段在 UI 上显式「未取数」，绝不补值。
 */
export type SegmentRow = {
  index?: number;
  signNo?: number;
  nakIndex?: number;
  nakName?: string;
  starLord?: string;
  subLord?: string;
  startLon?: number;
  endLon?: number;
  widthDeg?: number;
};

export type SegmentResult = { available: boolean; segment?: SegmentRow | null; targetLon?: number | null };

export type JudgeResult = {
  available: boolean;
  reason?: string;
  matter?: string;
  label?: string;
  verdict?: string;
  primaryHouse?: number;
  houses?: number[];
  negation?: number[];
  hit?: number[];
  negationHit?: number[];
  chain?: string[];
  cslSigTiers?: Record<string, number[]>;
};

export type TimingWindow = {
  level?: number;
  levelName?: string;
  lord?: string;
  start?: string;
  end?: string;
  active?: boolean;
  score?: number;
  reasons?: string[];
};

export type TimingPath = {
  available?: boolean;
  reason?: string;
  seedLord?: string;
  yearLengthDays?: number;
  moonNakshatra?: Record<string, unknown>;
  levels?: Array<{ level?: number; levelName?: string; periods?: unknown[] }>;
};

export type TimingResult = { path?: TimingPath | null; timingWindows?: TimingWindow[] };

export type TajakaAnnual = {
  available?: boolean;
  tajakaYear?: number;
  annualType?: string;
  ageCompleted?: number;
  dayBirth?: boolean;
  annualLagnaSign?: string;
  yearLord?: string | null;
  muntha?: { sign?: string; lord?: string; houseFromNatalLagna?: number };
  sahams?: Record<string, unknown>;
  yogas?: Record<string, unknown>;
  dasas?: unknown[];
  tripatakiNak?: { available?: boolean; baseNak?: string };
  harshaBala?: unknown;
  panchaVargeeyaBala?: unknown;
  aspects?: unknown;
  anniversaryAdjusted?: string;
  praveshMoment?: string;
};

export type PrashnaSector<T> = { data: T | null; error: string; pending: boolean };

export const PRASHNA_SCHOOL_LABELS: Record<PrashnaSchool, string> = {
  kp: "KP 问数",
  parashari: "Parāśarī 问时",
  tajika: "Tājika 问时",
};

/** 统一「缺字段 → 未取数」显示口径（绝不把 undefined/NaN 直接画出来）。 */
export function prashnaVal(v: unknown): string {
  if (typeof v === "string") return v.trim() || "暂无数据";
  if (typeof v === "number" && Number.isFinite(v)) return String(v);
  if (typeof v === "boolean") return v ? "是" : "否";
  return "暂无数据";
}

/** KP 判词输入：从**已验证的** prashna/full 的 kp 段取真实主判宫与 CSL 分层指示宫。 */
export function kpJudgeInputs(kp: unknown): { primaryHouse: number; cslHouses: number[] } | { reason: string } {
  const rec = asRecord(kp);
  const primaryHouse = Number(rec?.primaryHouse);
  if (!Number.isInteger(primaryHouse) || primaryHouse < 1 || primaryHouse > 12) {
    return { reason: "缺少主判宫设置" };
  }
  const rows = Array.isArray(rec?.cuspalSubLords) ? asRecordArray(rec.cuspalSubLords) : null;
  if (!rows || rows.length !== 12) return { reason: "缺少十二宫子主星数据" };
  const csl = typeof rows[primaryHouse - 1]?.subLord === "string" ? String(rows[primaryHouse - 1].subLord) : "";
  if (!csl) return { reason: `第 ${primaryHouse} 宫缺少子主星` };
  const significators = asRecord(rec?.significators);
  const cslSig = asRecord(significators?.[csl]);
  const ranked = cslSig?.ranked;
  if (!Array.isArray(ranked)) return { reason: `缺少子主星 ${csl} 的分层指示宫数据` };
  const houses = ranked.filter((h: unknown): h is number => typeof h === "number" && Number.isInteger(h));
  return { primaryHouse, cslHouses: houses };
}

/**
 * KP 应期输入 housesByPlanet：把 kp 段的 significators 还原为原版
 * `question_time_significators` 构造的 houses_by_planet —— 即每曜「本宫（C 层宫主宫）∪ 落宫（B 层）」，
 * 罗计再并入 nodeProxy 代理宫。这是同一集合的纯还原（不估算、不新增宫位）；缺 significators 返回 null。
 */
export function kpHousesByPlanet(kp: unknown): Record<string, number[]> | null {
  const rec = asRecord(kp);
  const sig = asRecord(rec?.significators);
  if (!sig) return null;
  const proxy = asRecord(rec?.nodeProxy) ?? {};
  const out: Record<string, number[]> = {};
  for (const [name, rawRow] of Object.entries(sig)) {
    const row = asRecord(rawRow);
    const set = new Set<number>();
    for (const tier of ["B", "C"] as const) {
      const list = Array.isArray(row?.[tier]) ? row[tier] : [];
      for (const h of list) if (typeof h === "number" && Number.isInteger(h)) set.add(h);
    }
    if (name === "Rahu" || name === "Ketu") {
      const proxyRow = asRecord(proxy[name]);
      const extra = Array.isArray(proxyRow?.houses) ? proxyRow.houses : [];
      for (const h of extra) if (typeof h === "number" && Number.isInteger(h)) set.add(h);
    }
    out[name] = [...set].sort((a, b) => a - b);
  }
  return Object.keys(out).length ? out : null;
}

/**
 * 问时月亮黄经：由响应自报月宿的 `index`+`progress` 反解
 * （`nakshatra_from_lon` 的逆运算：lon = ((index-1)+progress) × 360/27）。
 * 这是对真实返回值的算术还原，不是估算；缺 index/progress 返回 null（该块显示未取数）。
 */
export function moonLonOf(nakshatra: unknown): number | null {
  const rec = asRecord(nakshatra);
  const index = Number(rec?.index);
  const progress = Number(rec?.progress);
  if (!Number.isInteger(index) || index < 1 || index > 27) return null;
  if (!Number.isFinite(progress) || progress < 0 || progress > 1) return null;
  const span = 360 / 27;
  return (((index - 1) + progress) * span) % 360;
}
