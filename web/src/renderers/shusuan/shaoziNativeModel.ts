import { checkedShaoziNatal } from "../../platform/shusuan/shaoziNatal";
import { deriveShuSuanLocalCalendar } from "./shusuanLocalCalendar";

export type ShaoziChartProps = { params?: unknown; result?: unknown };

export type ShaoziInputs = {
  pillars: [string, string, string, string];
  gender: "" | "男" | "女";
  fatherAge: string;
  motherAge: string;
  lunarMonth: string;
  lunarDay: string;
  isLeapMonth: "" | "no" | "yes";
  yuan: "" | "shang" | "zhong" | "xia";
};

export type MingCount = { q: number; r: number; num: number; special?: boolean };
export type VerseText = { num: number | null; text: string | null };
export type Verses = Record<string, VerseText>;
export type BenmingCategory = Record<string, unknown> | null;
export type YaoRow = Record<string, unknown> & {
  pos?: number;
  yin?: boolean;
  moving?: boolean;
  zhi?: string;
  wuxing?: string;
  liuqin?: string;
  shiYing?: string;
  gz?: string;
  isShen?: boolean;
  fushen?: { zhi?: string; wuxing?: string; liuqin?: string } | null;
};
export type Dress = {
  gua?: { name?: string };
  yaos?: YaoRow[];
  palace?: string;
  palaceType?: { type?: string; shi?: number; ying?: number; palace?: string };
};
export type NatalReading = {
  school?: string;
  xianTian?: Record<string, unknown>;
  tianMing?: MingCount;
  diMing?: MingCount;
  renMing?: Record<string, unknown>;
  dress?: Dress;
  benming?: Record<string, BenmingCategory> | null;
  notes?: string[];
};
export type NatalOut = { reading: NatalReading; verses: Verses };
export type FoundationsResult = {
  xianTian: Record<string, unknown>;
  tianMing: MingCount;
  diMing: MingCount;
  renMing: Record<string, unknown>;
  houTian: Record<string, unknown> | null;
  najia: string[] | null;
};

export interface ShaoziPrefill {
  inputs: ShaoziInputs;
  /** 至少一柱来自本地历法（而非 chart.params 显式入参） */
  pillarsDerived: boolean;
  /** 农历月/日/闰月至少一项来自本地历法 */
  lunarDerived: boolean;
  /** 时区未提供，本地引擎按默认 +08:00 换算 */
  zoneDefaulted: boolean;
  /** 本地历法失败原因；为空表示可推导字段均已取得 */
  error: string;
}

export const CATEGORIES = ["性情", "祖业", "财运", "职业"] as const;
export const PILLAR_NAMES = ["年柱", "月柱", "日柱", "时柱"] as const;
export const PILLAR_KEYS = ["year", "month", "day", "hour"] as const;
export const YAO_NAMES = ["初爻", "二爻", "三爻", "四爻", "五爻", "六爻"];
const GAN = "甲乙丙丁戊己庚辛壬癸";
const ZHI = "子丑寅卯辰巳午未申酉戌亥";

export const paneStyle = {
  padding: 16,
  borderRadius: 14,
  border: "1px solid var(--xy-border,rgba(128,128,128,.22))",
  background: "var(--xy-surface,rgba(80,80,110,.08))",
} as const;
export const gridStyle = {
  display: "grid",
  gridTemplateColumns: "repeat(auto-fit,minmax(130px,1fr))",
  gap: 10,
} as const;
export const controlStyle = { display: "grid", gap: 4, fontSize: 12.5 } as const;
export const noteStyle = {
  fontSize: 12.5,
  lineHeight: 1.6,
  color: "var(--xy-text-secondary,rgba(100,100,110,.95))",
} as const;

export function obj(x: unknown): Record<string, unknown> {
  return x !== null && typeof x === "object" && !Array.isArray(x) ? (x as Record<string, unknown>) : {};
}
export function isRec(x: unknown): boolean {
  return x !== null && typeof x === "object" && !Array.isArray(x);
}
export function isInt(x: unknown): x is number {
  return typeof x === "number" && Number.isInteger(x);
}
export function isStr(x: unknown): x is string {
  return typeof x === "string" && x.length > 0;
}
export function isGz(x: unknown): x is string {
  return typeof x === "string" && x.length === 2 && GAN.includes(x[0]!) && ZHI.includes(x[1]!);
}
function lines6(x: unknown): boolean {
  return Array.isArray(x) && x.length === 6 && x.every((v) => v === 0 || v === 1);
}
function mingCountOk(x: unknown): boolean {
  const m = obj(x);
  return isInt(m.num) && isInt(m.q) && isInt(m.r);
}
export function show(v: unknown, fallback = "暂无数据"): string {
  if (typeof v === "string" && v.length > 0) return v;
  return typeof v === "number" && Number.isFinite(v) ? String(v) : fallback;
}
export function msg(e: unknown): string {
  return e instanceof Error ? e.message : String(e || "邵子神数计算暂未完成");
}

/** 从 chart.params 读取原版入参；缺失/不合法一律留空。 */
export function readShaoziInputs(input: unknown): ShaoziInputs {
  const p = obj(input);
  const arr = Array.isArray(p.pillars) && p.pillars.length === 4 ? p.pillars : null;
  const fromPillars = isRec(p.pillars) ? obj(p.pillars) : {};
  const four = obj(p.fourPillars);
  const cell = (v: unknown): string => {
    if (typeof v === "string") return v.trim();
    const r = obj(v);
    for (const key of ["ganzhi", "gz", "value"]) {
      if (typeof r[key] === "string") return String(r[key]).trim();
    }
    return "";
  };
  const pillarAt = (i: number): string => {
    if (arr) return cell(arr[i]);
    const direct = cell(fromPillars[PILLAR_KEYS[i]!]);
    return direct || cell(four[PILLAR_KEYS[i]!]);
  };
  const digits = (v: unknown, min: number, max: number): string => {
    const n = typeof v === "number" ? v
      : typeof v === "string" && /^\d{1,4}$/.test(v.trim()) ? Number(v.trim()) : NaN;
    return Number.isInteger(n) && n >= min && n <= max ? String(n) : "";
  };
  const rawGender = typeof p.gender === "string" ? p.gender.trim().toLowerCase() : p.gender;
  const gender: "" | "男" | "女" =
    rawGender === "male" || rawGender === "男" || p.gender === 1 || p.gender === "1" ? "男"
      : rawGender === "female" || rawGender === "女" || p.gender === 0 || p.gender === "0" ? "女" : "";
  const leap = p.isLeapMonth === "true" ? true : p.isLeapMonth === "false" ? false : p.isLeapMonth;
  const rawYuan = typeof p.yuan === "string" ? p.yuan.trim() : "";
  const yuan: "" | "shang" | "zhong" | "xia" =
    rawYuan === "shang" || rawYuan === "zhong" || rawYuan === "xia" ? rawYuan : "";
  return {
    pillars: [pillarAt(0), pillarAt(1), pillarAt(2), pillarAt(3)],
    gender,
    fatherAge: digits(p.fatherAge, 1, 130),
    motherAge: digits(p.motherAge, 1, 130),
    lunarMonth: digits(p.lunarMonth, 1, 12),
    lunarDay: digits(p.lunarDay, 1, 30),
    isLeapMonth: leap === true ? "yes" : leap === false ? "no" : "",
    yuan,
  };
}

export function buildShaoziPrefill(
  input: unknown,
  fallbackGender?: "male" | "female",
  dateStr?: string,
  timeStr?: string,
): ShaoziPrefill {
  const params = obj(input);
  const explicit = readShaoziInputs(params);
  const local = deriveShuSuanLocalCalendar({
    ...params,
    date: dateStr || params.date || "",
    time: timeStr || params.time || "",
  });
  let pillarsDerived = false;
  const pillars = PILLAR_KEYS.map((key, index) => {
    const value = explicit.pillars[index];
    if (value) return value;
    const derived = local.pillars[key];
    if (derived) {
      pillarsDerived = true;
      return derived;
    }
    return "";
  }) as [string, string, string, string];
  const gender: ShaoziInputs["gender"] = explicit.gender
    || (fallbackGender === "female" ? "女" : fallbackGender === "male" ? "男" : "");
  let lunarDerived = false;
  const lunarMonth = explicit.lunarMonth || (local.lunar ? String(local.lunar.month) : "");
  const lunarDay = explicit.lunarDay || (local.lunar ? String(local.lunar.day) : "");
  const isLeapMonth: ShaoziInputs["isLeapMonth"] = explicit.isLeapMonth
    || (local.lunar ? (local.lunar.leap ? "yes" : "no") : "");
  if ((!explicit.lunarMonth && lunarMonth) || (!explicit.lunarDay && lunarDay)
    || (!explicit.isLeapMonth && isLeapMonth)) {
    lunarDerived = true;
  }
  return {
    inputs: {
      pillars,
      gender,
      fatherAge: explicit.fatherAge,
      motherAge: explicit.motherAge,
      lunarMonth,
      lunarDay,
      isLeapMonth,
      yuan: explicit.yuan,
    },
    pillarsDerived,
    lunarDerived,
    zoneDefaulted: local.zoneDefaulted,
    error: local.error,
  };
}

export function checkedNatal(raw: unknown): NatalOut {
  return checkedShaoziNatal(raw) as NatalOut;
}

export function checkedFoundations(raw: unknown): FoundationsResult {
  const e = obj(raw), res = obj(e.Result), xt = obj(res.xianTian);
  const ht = res.houTian === null || res.houTian === undefined ? null : obj(res.houTian);
  const najia = res.najia === undefined ? null : res.najia;
  const bad = e.ResultCode !== 0 || e.completeShusuanReportAvailable !== false
    || res.completeReportAvailable !== false
    || !(xt.gua === null || isStr(xt.gua)) || !lines6(xt.lines)
    || !mingCountOk(res.tianMing) || !mingCountOk(res.diMing) || !isRec(res.renMing)
    || (ht !== null && (!isStr(ht.gua) || !isInt(ht.dongYao) || !isStr(ht.bianGua) || !lines6(ht.lines)))
    || !(najia === null || (Array.isArray(najia) && najia.length === 6 && najia.every((v) => typeof v === "string")));
  if (bad) throw new Error("邵子神数基础盘数据不完整，请稍后重试");
  return res as unknown as FoundationsResult;
}

export function yuanLabel(yuan: ShaoziInputs["yuan"]): string {
  return yuan === "shang" ? "上元" : yuan === "zhong" ? "中元" : yuan === "xia" ? "下元" : "暂无数据";
}

export function categoryDetails(cat: string, v: Record<string, unknown>): string[] {
  const parts: string[] = [];
  if (cat === "性情" && isStr(v.yaoName)) parts.push(`爻位 ${v.yaoName}`);
  if (cat === "职业" && isStr(v.posName)) parts.push(`爻位 ${v.posName}`);
  if (isStr(v.sound)) parts.push(`音 ${v.sound}`);
  if (isStr(v.gua)) parts.push(`卦 ${v.gua}`);
  if (isStr(v.guizangGua)) parts.push(`归藏 ${v.guizangGua}`);
  return parts;
}
