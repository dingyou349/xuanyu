import { isElectionCase } from "../../platform/election/electionCase";
import { ASTRO_FULL_HOUSE_SYSTEMS, ASTRO_SIDEREAL_AYANAMSA_OPTIONS } from "../astroSettings/astroOriginalSettingsOptions";
import { isSiderealZodiacal } from "../astroSettings/astroCustomAyanamsa";
import { stripDivinationClassical } from "../horary/useDivinationClassical";
import {
  DAY_RULERS,
  ELECTION_PARAM_SPEC,
  WEST_SCHOOL_ORDER,
  momentKey,
  normalizeDateText,
  normalizeTimeText,
} from "../../platform/election";
import type { ScanResult } from "../../platform/election/electionNative";

export interface ElectionPanelProps {
  chart?: unknown;
  dateStr?: string;
  timeStr?: string;
  zone?: string;
  lon?: number;
  lat?: number;
  referenceLayout?: boolean;
  active?: boolean;
}

export interface ElectionParamOption {
  value: string | number | boolean;
  label: string;
}

export interface ElectionParamSpecItem {
  key: string;
  label: string;
  options: ElectionParamOption[];
}

export interface ElectionSchoolConfig {
  cn: string;
  hsys?: number;
}

export interface ElectionTopicItem {
  value: string;
  label: string;
}

export interface ElectionTopicGroup {
  label: string;
  values: string[];
}

export interface ElectionSignInfo {
  cn: string;
  body_parts?: string[];
}

export interface ElectionChartResult {
  chart: {
    objects: Array<Record<string, unknown>>;
    timerStar?: unknown;
    dayerStar?: unknown;
    nongli?: unknown;
    antiscias?: unknown;
    [key: string]: unknown;
  };
  params?: Record<string, unknown>;
  mutuals?: unknown;
  surround?: unknown;
  [key: string]: unknown;
}

export interface ElectionNote {
  pol: string;
  text: string;
  kind?: string;
}

export interface ElectionFinding {
  polarity?: string;
  text_zh?: string;
  message?: string;
}

export interface ElectionSectionScore {
  key: string;
  title: string;
  score: number;
  verdict: string;
  findings?: ElectionFinding[];
}

export interface ElectionConsiderationItem {
  key: string;
  title: string;
  detail?: string;
  meaning?: string;
  hit?: boolean;
  severity?: string;
}

export interface ElectionLotRow {
  id: string;
  cn: string;
  signCn: string;
  signlon: number | string;
  house?: number;
  dispositorCn: string;
  use: string;
}

export interface ElectionJudgment {
  __error?: string;
  base: number;
  penalty: number;
  castMoment: string;
  topic: { cn: string; topic_id?: string };
  westSchool: { cn: string };
  calibre: { eff: unknown; summary: string[] };
  overall: {
    score: number;
    grade: string;
    gradeCn: string;
    headline: string;
    no_perfect_chart_note: string;
  };
  sections: ElectionSectionScore[];
  hard_flags: Array<{ severity: string; message: string }>;
  topicPack: {
    passed: number;
    total: number;
    items: Array<{ pass: boolean; kind?: string; label: string }>;
    notes?: string;
  };
  facts: {
    lots: { hermetic: ElectionLotRow[]; topical: ElectionLotRow[] };
    topicLotIds?: string[];
    [key: string]: unknown;
  };
  considerations: {
    verdictCn: string;
    hitCount: number;
    astrologer7th: Array<{ title: string }>;
    lilly: ElectionConsiderationItem[];
    ramesey: ElectionConsiderationItem[];
    bonatti: ElectionConsiderationItem[];
  };
  timing: Array<{ otherCn: string; angle: number | string; orb?: number | null }>;
  crisis?: { text: string } | null;
  natal?: { available?: boolean; notes?: ElectionNote[] } | null;
  mundane?: { available?: boolean; notes: ElectionNote[] } | null;
  recommendations: string[];
}

export interface SelectedNatalChart {
  name: string;
  result: ElectionChartResult;
  params: Record<string, unknown>;
}

export interface ElectionScanState {
  busy: boolean;
  mode: "hours" | "days";
  done: number;
  total: number;
  result: ScanResult | null;
  error: string;
}

export interface ElectionCaseSeed {
  date: string;
  time: string;
  extra: Record<string, unknown>;
  calibre: Record<string, unknown>;
  result: ElectionChartResult;
  params: Record<string, unknown>;
}

export const SEV_CN: Record<string, string> = {
  critical: "严重·红线", high: "较重", medium: "中等", low: "轻微", info: "注记",
};
export const VERD_CN: Record<string, string> = { good: "吉", neutral: "平", caution: "留意", bad: "凶" };
export const VERD_COLOR: Record<string, string> = { good: "var(--xy-success)", neutral: "var(--xy-info)", caution: "var(--xy-warning)", bad: "var(--xy-danger)" };
export const GRADE_TONE: Record<string, string> = { 极佳: "var(--xy-success)", 不错: "var(--xy-accent)", 中等: "var(--xy-info)", 欠佳: "var(--xy-warning)", "不宜（含红线）": "var(--xy-danger)" };
export const GRADE_DESC: Record<string, string> = {
  excellent: "窗口内难得的好时刻。", good: "吉多于凶，可用。", fair: "吉凶参半，可再优化。",
  poor: "凶多于吉，建议换时刻。", disqualified: "命中硬伤，强烈建议另择时刻。",
};
export const STAR_CN: Record<string, string> = {
  sun: "太阳", moon: "月亮", mercury: "水星", venus: "金星", mars: "火星", jupiter: "木星", saturn: "土星",
};

export const paneStyle = {
  padding: 14, borderRadius: 14, display: "grid", gap: 10,
  border: "1px solid var(--xy-border)",
  background: "var(--xy-surface)",
} as const;
export const noteStyle = { fontSize: 12.5, lineHeight: 1.7, color: "var(--xy-text-secondary)" } as const;
export const cellStyle = { padding: "4px 6px", borderTop: "1px dashed rgba(148,163,184,.25)" } as const;
export const labelStyle = { fontSize: 12, display: "grid", gap: 4 } as const;
export const CONTROL_STYLE = { padding: "6px 8px", borderRadius: 8, border: "1px solid var(--xy-border-strong)", background: "transparent", color: "inherit" } as const;

export const CHALDEAN_HOUR_RING = ["saturn", "jupiter", "mars", "sun", "venus", "mercury", "moon"];

export function hourRuler(weekday: number, hour1to24: number): string {
  const start = CHALDEAN_HOUR_RING.indexOf(DAY_RULERS[weekday] as string);
  return CHALDEAN_HOUR_RING[(start + hour1to24 - 1) % 7];
}

export const asRecord = (value: unknown): Record<string, unknown> | null =>
  value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : null;

export function electionResultOf(chart: unknown): ElectionChartResult | null {
  const c = asRecord(chart);
  if (!c) return null;
  const r = asRecord(c.result) || c;
  const ch = asRecord(r.chart);
  const objects = ch && Array.isArray(ch.objects) ? ch.objects : null;
  return objects ? (r as ElectionChartResult) : null;
}

export function missingElectionReadings(result: unknown): string[] {
  const root = asRecord(result);
  if (!root) return [];
  const chart = asRecord(root.chart);
  const objects = Array.isArray(chart?.objects) ? chart.objects : [];
  const has = (key: string) => objects.some((object) => asRecord(object)?.[key] != null);
  const readings: Array<[label: string, present: boolean]> = [
    ["本质尊贵", has("selfDignity") || has("dignities")],
    ["游走", has("isPeregrining")],
    ["盘内空亡标记", has("isVOC")],
    ["星体地平位置", has("aboveHorizon")],
    ["时主与日主", Boolean(chart?.timerStar || chart?.dayerStar)],
    ["农历", Boolean(chart?.nongli)],
    ["映点、互容与围攻", Boolean(chart?.antiscias || root.mutuals || root.surround)],
  ];
  return readings.filter(([, present]) => !present).map(([label]) => label);
}

export const textOf = (value: unknown): string => (value === undefined || value === null ? "" : String(value));
export const noteColor = (pol: string): string => (pol === "positive" ? "var(--xy-success)" : pol === "negative" ? "var(--xy-danger)" : "inherit");
export const noteMark = (pol: string): string => (pol === "positive" ? "▲" : pol === "negative" ? "▼" : "·");

const ELECTION_SETTINGS_KEY = "horosa.election.settings.v1";

export function readElectionSettings() {
  try {
    const value = asRecord(JSON.parse(localStorage.getItem(ELECTION_SETTINGS_KEY) || "{}")) || {};
    const school = typeof value.westSchool === "string" && (WEST_SCHOOL_ORDER as string[]).includes(value.westSchool) ? value.westSchool : "modern_main";
    const house = typeof value.hsys === "number" && ASTRO_FULL_HOUSE_SYSTEMS.some(item => item.value === value.hsys) ? value.hsys : 0;
    const zodiac = Number(value.zodiacal) === 1 ? 1 : 0;
    const ayanamsa = typeof value.siderealAyanamsa === "string" && ASTRO_SIDEREAL_AYANAMSA_OPTIONS.some(item => item.value === value.siderealAyanamsa) ? value.siderealAyanamsa : "lahiri";
    const calibre: Record<string, unknown> = {};
    const savedParams = asRecord(value.electionParams) || {};
    for (const spec of ELECTION_PARAM_SPEC as ElectionParamSpecItem[]) {
      if (spec.key === "querentGender") continue;
      const saved = savedParams[spec.key];
      const match = spec.options.find((item) => item.value === saved);
      if (match) calibre[spec.key] = match.value;
    }
    return { school, house, zodiac, ayanamsa, calibre };
  } catch {
    return { school: "modern_main", house: 0, zodiac: 0, ayanamsa: "lahiri", calibre: {} };
  }
}

export function saveElectionSettings(patch: Record<string, unknown>) {
  try {
    const existing = asRecord(JSON.parse(localStorage.getItem(ELECTION_SETTINGS_KEY) || "{}")) || {};
    localStorage.setItem(ELECTION_SETTINGS_KEY, JSON.stringify({ ...existing, ...patch }));
  } catch { /* in-memory controls still work */ }
}

export function coordinateValue(raw: unknown, axis: "lat" | "lon"): number | null {
  const text = String(raw ?? "").trim();
  if (!text) return null;
  const match = /^(\d{1,3})([nsew])(\d{1,2})(?::(\d{1,2}(?:\.\d+)?))?$/i.exec(text);
  let value: number;
  if (match) {
    if (!(axis === "lat" ? /[ns]/i : /[ew]/i).test(match[2]) || Number(match[3]) >= 60 || Number(match[4] || 0) >= 60) return null;
    value = (Number(match[1]) + Number(match[3]) / 60 + Number(match[4] || 0) / 3600) * (/[sw]/i.test(match[2]) ? -1 : 1);
  } else {
    if (!/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/.test(text)) return null;
    value = Number(text);
  }
  return Number.isFinite(value) && Math.abs(value) <= (axis === "lat" ? 90 : 180) ? value : null;
}

export function readCaseSeed(chart: unknown): ElectionCaseSeed | null {
  if (!isElectionCase(chart) || !electionResultOf(chart)) return null;
  const root = asRecord(chart) || {};
  const params = asRecord(root.params) || {};
  const date = normalizeDateText(textOf(params.date));
  const time = normalizeTimeText(textOf(params.time));
  if (!momentKey(date, time)) return null;
  const settings = asRecord(root.settings);
  const extra = asRecord(settings?.extra) || {};
  const extraParams = asRecord(extra.electionParams) || {};
  const calibre: Record<string, unknown> = {};
  for (const spec of ELECTION_PARAM_SPEC as ElectionParamSpecItem[]) {
    const match = spec.options.find((item) => item.value === extraParams[spec.key]);
    if (match) calibre[spec.key] = match.value;
  }
  const result = electionResultOf(chart)!;
  return {
    date, time, extra, calibre,
    result: { ...result, params: { ...stripDivinationClassical(result.params), ...params } },
    params,
  };
}

export function isCaseSidereal(caseSeed: ElectionCaseSeed | null): boolean {
  return Boolean(caseSeed && isSiderealZodiacal(caseSeed.params.zodiacal));
}
