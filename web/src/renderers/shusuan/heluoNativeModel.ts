import type { ShuSuanLivePlainSummary } from "./shusuanPlainInsights";

export type FourPillars = { year: string; month: string; day: string; hour: string };

export interface HeluoGuaData {
  name?: string;
  lines?: number[];
  yuan?: number;
  [key: string]: unknown;
}

export interface HeluoReading extends Record<string, unknown> {
  xian?: HeluoGuaData;
  hou?: HeluoGuaData;
  tian?: number | string;
  di?: number | string;
  tianGua?: string;
  diGua?: string;
  gender?: string;
}

export interface HeluoSegmentRow extends Record<string, unknown> {
  ageStart?: number;
  ageEnd?: number;
  yearStart?: number;
  years?: number;
  gua?: string;
  lines?: number[];
  pos?: number;
  yang?: boolean;
}

export interface HeluoPeriodItem extends Record<string, unknown> {
  gua?: string;
  year?: number | string;
  pos?: number;
  lines?: number[];
  age?: number;
  gz?: string;
  ganzhi?: string;
  zhi?: string;
  label?: string;
  month?: number;
  day?: number;
}

export interface HeluoTextEntry {
  gua: string;
  pos: number;
  source: Record<string, unknown>;
  yao: Record<string, unknown>;
}

export interface HeluoNativeEnvelope {
  ResultCode: number;
  Result: {
    reading: HeluoReading;
    daYun: { all: HeluoSegmentRow[] };
    selected: {
      selection: Record<string, unknown>;
      segment: HeluoSegmentRow;
      years: HeluoPeriodItem[];
      year: HeluoPeriodItem;
      months: HeluoPeriodItem[];
      month: HeluoPeriodItem;
      days: HeluoPeriodItem[];
      day: HeluoPeriodItem;
    };
    texts: Record<string, HeluoTextEntry>;
    birth?: {
      fourPillars: FourPillars;
      rawParts: Record<string, unknown>;
      apparentParts: Record<string, unknown>;
      ganzhiYearBase: number;
      yearNaYin: string;
      yearNaYinElement: string;
    };
    lunarInspection?: {
      gregorianDate: string;
      zone: string;
      lunarYear: number;
      lunarMonth: number;
      lunarDay: number;
      isLeap: boolean;
      monthLength: number;
      isSmallMonth: boolean;
      lunarYearText: string;
      lunarMonthText: string;
      lunarDayText: string;
      source: string;
      heLuoIndexMapped: false;
    } | null;
    solarTerm?: {
      term: string;
      houLabel: string;
      hg: string[];
      fh: string[];
      tuyong: boolean;
      quarter: string;
    } | null;
    judgement?: Record<string, unknown> | null;
    analysisStatus?:
      | "verified"
      | "outside_verified_solar_term_range_1801_2398"
      | "unsupported_nonstandard_zone"
      | "unsupported_nonstandard_birth_date";
    originalFullSnapshot?: string | null;
    completeShusuanReportAvailable: boolean;
  };
}

export type HeluoResult = HeluoNativeEnvelope["Result"];

const STEMS = "甲乙丙丁戊己庚辛壬癸";
const BRANCHES = "子丑寅卯辰巳午未申酉戌亥";
const GANZHI = /^[甲乙丙丁戊己庚辛壬癸][子丑寅卯辰巳午未申酉戌亥]$/u;
export const HELUO_PILLAR_KEYS = ["year", "month", "day", "hour"] as const;
export const HELUO_PILLAR_NAMES = { year: "年柱", month: "月柱", day: "日柱", hour: "时柱" } as const;

export const heluoBoxStyle = {
  display: "grid",
  gap: 12,
  padding: 16,
  borderRadius: 14,
  border: "1px solid var(--xy-border,rgba(128,128,128,.2))",
  background: "var(--xy-surface,rgba(80,80,110,.08))",
} as const;
export const heluoControlStyle = { display: "grid", gap: 6 } as const;
export const heluoGridStyle = {
  display: "grid",
  gridTemplateColumns: "repeat(auto-fit,minmax(150px,1fr))",
  gap: 10,
} as const;

export function heluoRecord(x: unknown): Record<string, unknown> {
  return x && typeof x === "object" && !Array.isArray(x) ? (x as Record<string, unknown>) : {};
}

export function validHeluoGz(value: string): boolean {
  return GANZHI.test(value) && STEMS.indexOf(value[0]) % 2 === BRANCHES.indexOf(value[1]) % 2;
}

function knownGz(value: unknown): string {
  if (typeof value === "string" && validHeluoGz(value.trim())) return value.trim();
  const v = heluoRecord(value);
  for (const key of ["ganzhi", "gz", "yearGz", "value"]) {
    if (typeof v[key] === "string" && validHeluoGz(String(v[key]))) return String(v[key]);
  }
  return "";
}

export function readHeluoFourPillars(chart: { params?: unknown; result?: unknown }): FourPillars {
  const p = heluoRecord(chart.params), r = heluoRecord(chart.result);
  const pools = [heluoRecord(p.fourPillars), heluoRecord(r.nativePillars), heluoRecord(r.fourPillars), heluoRecord(p.pillars)];
  const extracted = {} as FourPillars;
  for (const key of HELUO_PILLAR_KEYS) {
    extracted[key] = pools.map((pool) => knownGz(pool[key])).find(Boolean) || "";
  }
  return extracted;
}

export function heluoErrText(reason: unknown): string {
  return reason instanceof Error ? reason.message : String(reason || "计算暂未完成，请稍后重试");
}

export function validateHeluoNative(envelope: HeluoNativeEnvelope, requireBirth = false): HeluoResult {
  const e = heluoRecord(envelope), out = heluoRecord(e.Result);
  if (
    e.ResultCode !== 0 || out.completeShusuanReportAvailable !== false
    || ["xian", "hou"].some((key) => {
      const gua = heluoRecord(heluoRecord(out.reading)[key]);
      return typeof gua.name !== "string" || !gua.name || !Array.isArray(gua.lines)
        || gua.lines.length !== 6 || gua.lines.some((line: unknown) => line !== 0 && line !== 1)
        || !Number.isInteger(gua.yuan) || Number(gua.yuan) < 1 || Number(gua.yuan) > 6;
    })
    || !Array.isArray(heluoRecord(out.daYun).all)
    || (heluoRecord(out.daYun).all as unknown[]).length !== 12
    || !Array.isArray(heluoRecord(out.selected).years) || !Array.isArray(heluoRecord(out.selected).months)
    || !Array.isArray(heluoRecord(out.selected).days)
    || !heluoRecord(out.selected).selection || !heluoRecord(out.selected).day
    || !heluoRecord(out.texts).day || !heluoRecord(out.texts).year
    || (requireBirth && (
      (["year", "month", "day", "hour"] as const)
        .some((key) => !validHeluoGz(String(heluoRecord(heluoRecord(out.birth).fourPillars)[key] || "")))
      || !Number.isInteger(heluoRecord(out.birth).ganzhiYearBase)
      || typeof heluoRecord(out.birth).yearNaYin !== "string"
      || !["金", "木", "水", "火", "土"].some((el) =>
        String(heluoRecord(out.birth).yearNaYin).endsWith(el) && heluoRecord(out.birth).yearNaYinElement === el)
      || typeof out.analysisStatus !== "string"
      || !["verified", "outside_verified_solar_term_range_1801_2398",
        "unsupported_nonstandard_zone", "unsupported_nonstandard_birth_date"].includes(String(out.analysisStatus))
      || (out.analysisStatus === "verified" && (
        heluoRecord(heluoRecord(out.judgement).extras).nayin !== heluoRecord(out.birth).yearNaYinElement
        || !heluoRecord(out.solarTerm).term || !heluoRecord(out.judgement).judge || !heluoRecord(out.judgement).shiJi
        || typeof out.originalFullSnapshot !== "string"
        || !["[起命]", "[先天卦·元堂爻辞]", "[后天卦·元堂爻辞]",
          "[命运篇]", "[起卦详情]", "[大限·岁运]", "[流年·岁运]", "[断验]",
          "| 岁段 | 卦 | 爻 | 爻性 |", "| 岁 | 年·干支 | 卦 | 爻 |"]
          .every((section) => String(out.originalFullSnapshot).includes(section))))
      || !heluoRecord(out.lunarInspection).gregorianDate
      || (heluoRecord(out.lunarInspection).heLuoIndexMapped !== false
        && heluoRecord(out.lunarInspection).gregorianDate !== undefined)
      || (heluoRecord(out.lunarInspection).gregorianDate !== undefined && (
        !Number.isInteger(heluoRecord(out.lunarInspection).monthLength)
        || ![29, 30].includes(Number(heluoRecord(out.lunarInspection).monthLength))
        || !Number.isInteger(heluoRecord(out.lunarInspection).lunarDay)
        || Number(heluoRecord(out.lunarInspection).lunarDay) < 1
        || Number(heluoRecord(out.lunarInspection).lunarDay) > Number(heluoRecord(out.lunarInspection).monthLength)
      ))
    ))
  ) {
    throw new Error("河洛盘面结果不完整，请稍后重试");
  }
  return envelope.Result;
}

export function buildHeluoLiveSummary(native: HeluoResult, dateStr: string): ShuSuanLivePlainSummary {
  const r = native.reading || {};
  const x = r.xian || {};
  const h = r.hou || {};
  const jdg = native.analysisStatus === "verified" ? heluoRecord(native.judgement) : {};
  const ex = heluoRecord(jdg.extras);
  const ge = heluoRecord(jdg.mingGe);
  const sj = heluoRecord(jdg.shiJi);
  const allSegs = Array.isArray(native.daYun?.all) ? native.daYun.all : [];
  const birthY = Number(dateStr.slice(0, 4));
  const curAge = Number.isInteger(birthY) && birthY > 0 ? new Date().getFullYear() - birthY + 1 : null;
  const curSeg = curAge != null
    ? allSegs.find((seg) => curAge >= Number(seg.ageStart) && curAge <= Number(seg.ageEnd))
    : null;
  const lineLabel = (lines: unknown, pos: unknown) => {
    const n = Number(pos);
    if (!Array.isArray(lines) || n < 1 || n > 6) return "—";
    const s = lines[n - 1] ? "九" : "六";
    return n === 1 ? `初${s}` : n === 6 ? `上${s}` : `${s}${["", "", "二", "三", "四", "五"][n]}`;
  };
  const xYuan = lineLabel(x.lines, x.yuan);
  const hYuan = lineLabel(h.lines, h.yuan);
  const highlights: NonNullable<ShuSuanLivePlainSummary["highlights"]> = [
    {
      id: "heluo-pair",
      label: `先天「${x.name || "—"}」（元堂 ${xYuan}）→ 后天「${h.name || "—"}」（${hYuan}）`,
      badge: "主卦流转",
      tone: "accent",
      detail: String(ex.jianDuan || `天数 ${String(r.tian ?? "")}（${String(r.tianGua ?? "")}）与地数 ${String(r.di ?? "")}（${String(r.diGua ?? "")}）起先天主卦，再由元堂变爻立后天卦，串联前半生与后半生轨迹。`),
    },
  ];
  if (curSeg) {
    highlights.push({
      id: "heluo-current-seg",
      label: `当前大限（${curAge} 虚岁 · ${String(curSeg.ageStart ?? "")}–${String(curSeg.ageEnd ?? "")} 岁）：${String(curSeg.gua ?? "")}卦`,
      badge: curSeg.yang ? "阳爻 9 年" : "阴爻 6 年",
      tone: "auspicious",
      detail: `当下正行「${String(curSeg.gua ?? "")}」大限（动爻 ${lineLabel(curSeg.lines, curSeg.pos)}），可在左侧大限表点开该行查看逐年流年卦与爻辞。`,
    });
  }
  if (ge.jiCount != null || sj.hitCount != null) {
    highlights.push({
      id: "heluo-mingge",
      label: `命格与十吉：吉 ${String(ge.jiCount ?? 0)}/12 · 十吉 ${String(sj.hitCount ?? 0)}/10`,
      badge: String(ge.jiGe || "格局概览"),
      tone: "neutral",
      detail: [
        ge.jiGe ? `吉格：${String(ge.jiGe)}` : "",
        ge.xiongGe ? `留意：${String(ge.xiongGe)}` : "",
        Array.isArray(sj.hit) && sj.hit.length ? `十吉命中：${(sj.hit as string[]).join("、")}` : "",
      ].filter(Boolean).join("；") || "详见左侧起卦详情与卦气旺衰。",
    });
  }
  return {
    school: "heluo",
    headline: `${x.name || "—"} → ${h.name || "—"}`,
    metrics: [
      { label: "先天卦", value: x.name ? `${x.name}（${xYuan}）` : "—", tone: "accent" },
      { label: "后天卦", value: h.name ? `${h.name}（${hYuan}）` : "—" },
      { label: "天地之数", value: `天${String(r.tian ?? "—")}（${String(r.tianGua ?? "—")}）· 地${String(r.di ?? "—")}（${String(r.diGua ?? "—")}）` },
      { label: "十吉 / 命格", value: sj.hitCount != null ? `十吉 ${String(sj.hitCount)}/10` : `${String(r.gender || "")}命` },
    ],
    highlights,
    aiFocus: `先天卦 ${x.name || ""}（元堂 ${xYuan}）、后天卦 ${h.name || ""}（${hYuan}），天数 ${String(r.tian ?? "")}、地数 ${String(r.di ?? "")}${curSeg ? `，当前 ${curAge} 岁正行 ${String(curSeg.gua ?? "")} 大限` : ""}`,
  };
}
