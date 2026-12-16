import type { ReactNode } from "react";
import { HORARY_SCHOOLS, HORARY_PARAM_SPEC } from "../../platform/horary/horarySchools.js";
import { HORARY_CATEGORIES, CAMP_OPTIONS } from "../../platform/horary/horaryCore.js";

export interface HoraryOptionItem {
  value: string | number | boolean;
  label: string;
}

export interface HoraryParamSpecItem {
  key: string;
  label: string;
  scope?: string;
  type: "switch" | "select" | string;
  default: unknown;
  options?: HoraryOptionItem[];
}

export interface HorarySchoolConfig {
  cn: string;
  desc: string;
  backend?: Record<string, unknown>;
  judge?: Record<string, unknown>;
}

export interface HoraryPanelProps {
  chart?: unknown;
  dateStr?: string;
  timeStr?: string;
  zone?: string;
  initialSchool?: string;
  onSchoolChange?: (school: string) => void;
  referenceLayout?: boolean;
  timeLocationControls?: ReactNode;
  displayControls?: ReactNode;
  wheel?: ReactNode;
  mobileStageControls?: ReactNode;
  active?: boolean;
  globalRevision?: number;
  layerDisabled?: boolean;
  termRingEnabled?: boolean;
  initialCaseState?: unknown;
  onCaseStateChange?: (state: HoraryCaseState) => void;
  onApplyCamp?: (state: HoraryCaseState) => string | null;
}

export type HoraryCaseState = {
  horarySchool: string; questionCategory: string; horaryOverrides: Record<string, unknown>;
  questionText: string; castingCamp: string; sincerityConfirmed: boolean; confirmYouthMatch: boolean;
  isEventChart: boolean; turnP: number; turnT: number; querentLon: string; querentLat: string;
  querentDate: string; querentTime: string; querentZone: string; querentPlace: string; activeView: string;
  chartFocus: boolean; overlayPerfection: boolean; overlayAntiscia: boolean; overlayTerms: boolean; overlayStars: boolean;
};

export interface HoraryChartResult {
  params?: Record<string, unknown>;
  chart: { objects: unknown[]; [key: string]: unknown };
  [key: string]: unknown;
}

export interface HoraryTextItem {
  text: string;
  polarity?: string;
  label?: string;
}

export interface HoraryConsideration {
  key: string;
  idx: number;
  text_zh: string;
  hit?: boolean;
  mitigable?: boolean;
  mitigated?: boolean;
  mitigatedBy?: string[];
}

export interface HoraryMoleHint {
  source: string;
  sign: string;
  parts: string | string[];
  side?: string;
  frontBack?: string;
  updown?: string;
}

export interface HoraryPlanetFact {
  chartId?: string;
  sign?: string;
  signlon?: number;
  selfDignity?: string[];
  peregrine?: boolean;
  dignityScore: number;
  angularity: string;
  house?: number | string;
}

export interface HoraryFacts {
  result?: unknown;
  houses?: Record<number, { ruler?: string }>;
  planets: Record<string, HoraryPlanetFact>;
  meta: { dayRuler?: string };
}

export interface HoraryMoonAspect {
  other: string;
  angle: number;
  orb: number;
  nature?: string;
  tDays?: number | string;
}

export interface HoraryAspectRow {
  a: string;
  b: string;
  angle: number;
  orb: number;
  applying?: boolean;
  exact?: boolean;
  nature?: string;
}

export interface HoraryConditionEntry {
  score: number;
  findings?: Array<{ polarity?: string; text_zh: string }>;
  accidental?: { total: number; items: Array<{ text_zh: string }> };
}

export interface HoraryLotEntry {
  id: string;
  cn: string;
  signCn: string;
  signlon: number;
  dispCn?: string;
  use?: string;
}

export interface HoraryJudgment {
  significators: {
    querentKey: string;
    quesitedKey: string;
    quesitedLabel?: string;
    quesitedHouse?: number;
    turned?: { personHouse: number; radicalHouse: number; turnedHouse: number };
    natural?: string;
    naturalPromoted?: boolean;
    coSignificators?: string[];
    sharedRuler?: { planet: string; note?: string };
  };
  radicality: {
    considerations?: { items?: HoraryConsideration[]; mode?: string };
    hourAgreement?: { available?: boolean; agree?: boolean; hits: Array<{ text: string }> };
    moleHints?: HoraryMoleHint[];
  };
  perfection?: { detail: string[] } | null;
  verdict: {
    leaning: string;
    profile?: string;
    bandCn?: string;
    confidence?: number;
    guards?: unknown[];
    posScore: number;
    negScore: number;
    positive?: HoraryTextItem[];
    negative?: HoraryTextItem[];
    conditions?: HoraryTextItem[];
  };
  facts: HoraryFacts;
  topic?: { title: string; lines: HoraryTextItem[] } | null;
  queries: {
    canHappen: { text: string };
    goodEvil: { text: string };
    reportTrue: { text: string };
    where?: { dir: string; terrain: string; distance: string } | null;
    when?: { text: string } | null;
    outcome?: { text: string } | null;
  };
  hourRuler: string;
  hourAgreement?: { agree?: boolean; text: string } | null;
  almuten?: { asc?: { winners: string[] }; quesitedCusp?: { winners: string[] } } | null;
  moonPromotion?: { promote?: boolean; reasons: string[] } | null;
  fixedStars?: Array<{ nature?: string; point: string; star: string; meaning: string }>;
  backendStars?: Record<string, Array<{ cn?: string; star: string; orb: number }>>;
  besiegement?: Array<{
    target: string;
    kind?: string;
    nature?: string;
    severe?: boolean;
    targetRetro?: boolean;
    besiegers?: Array<{ id: string; aspect: number; delta?: number; retro?: boolean }>;
    defense?: Array<{ id: string; aspect: number; against: string; strong?: boolean }>;
  }>;
  conditions: Record<string, HoraryConditionEntry>;
  moonStory: { separating?: HoraryMoonAspect[]; applying?: HoraryMoonAspect[]; immediate?: HoraryMoonAspect[] };
  moonFinal?: HoraryMoonAspect | null;
  allAspects?: HoraryAspectRow[];
  thirds: { count: number; total: number; fraction: string };
  tripSystem?: string;
  timing?: {
    text: string;
    variant?: string;
    baseKey?: string;
    modifiers?: string[];
    adjustedQuantity?: number | string;
    unit?: string;
    secondLaw?: { text: string };
  } | null;
  lots?: {
    convention: string;
    fortune: HoraryLotEntry;
    spirit: HoraryLotEntry;
    extended?: HoraryLotEntry[];
  } | null;
  describe?: Array<{ role: string; title: string; temper?: string; body: string }>;
  theft?: { thief: string; obj: string; steps: HoraryTextItem[] } | null;
}

export interface NaturalSignificatorEntry {
  cn: string;
  glyph: string;
  persons: string[];
  things: string[];
  note?: string;
}

export interface HoraryMidpointResult {
  kind: "querent" | "midpoint";
  ok: boolean;
  lat?: number;
  lng?: number;
}

export const HORARY_TEXT = {
  section: { padding: 12, borderRadius: 12, border: "1px solid var(--xy-border,rgba(128,128,128,.22))", background: "var(--xy-surface,rgba(80,80,110,.08))", marginBottom: 10 } as const,
  head: { margin: "0 0 6px", fontSize: 14 } as const,
  note: { fontSize: 12, lineHeight: 1.6, color: "var(--xy-text-secondary,rgba(100,100,110,.95))" } as const,
  grid: { display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(160px,1fr))", gap: 8 } as const,
  field: { display: "grid", gap: 4, fontSize: 12.5 } as const,
  line: { fontSize: 12.5, lineHeight: 1.7, margin: "2px 0" } as const,
  pos: { color: "var(--xy-success)" } as const,
  neg: { color: "var(--xy-danger)" } as const,
};

export const HORARY_SEVEN = ["sun", "moon", "mercury", "venus", "mars", "jupiter", "saturn"];
export const HORARY_ASPECT_CN: Record<number, string> = { 0: "合相", 60: "六合", 90: "四分(刑)", 120: "三合", 180: "对分(冲)" };
export const HORARY_PARAM_SPECS = HORARY_PARAM_SPEC as HoraryParamSpecItem[];
export const HORARY_SCHOOL_MAP = HORARY_SCHOOLS as Record<string, HorarySchoolConfig>;
export const HORARY_CATEGORY_LIST = HORARY_CATEGORIES as Array<{ value: string; label: string }>;
export const HORARY_CAMP_LIST = CAMP_OPTIONS as Array<{ value: string; label: string }>;

const asRec = (value: unknown): Record<string, unknown> =>
  value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : {};

export function readHoraryCaseState(value: unknown, initialSchool?: string): HoraryCaseState {
  const raw = asRec(value);
  const overrides: Record<string, unknown> = {};
  const rawOverrides = asRec(raw.horaryOverrides);
  if (raw.horaryOverrides && typeof raw.horaryOverrides === "object" && !Array.isArray(raw.horaryOverrides)) {
    for (const spec of HORARY_PARAM_SPECS) {
      const entry = rawOverrides[spec.key];
      if (spec.type === "switch" ? typeof entry === "boolean" : spec.options?.some((option) => option.value === entry)) overrides[spec.key] = entry;
    }
  }
  const school = typeof raw.horarySchool === "string" && HORARY_SCHOOL_MAP[raw.horarySchool] ? raw.horarySchool : initialSchool || "classical";
  const validHouse = (n: unknown, fallback: number) => Number.isInteger(n) && Number(n) >= 1 && Number(n) <= 12 ? Number(n) : fallback;
  return {
    horarySchool: school,
    questionCategory: typeof raw.questionCategory === "string" && HORARY_CATEGORY_LIST.some((item) => item.value === raw.questionCategory) ? raw.questionCategory : "general",
    horaryOverrides: overrides,
    questionText: typeof raw.questionText === "string" ? raw.questionText.slice(0, 200) : "",
    castingCamp: typeof raw.castingCamp === "string" && HORARY_CAMP_LIST.some((item) => item.value === raw.castingCamp) ? raw.castingCamp : "astrologer",
    sincerityConfirmed: typeof raw.sincerityConfirmed === "boolean" ? raw.sincerityConfirmed : true,
    confirmYouthMatch: raw.confirmYouthMatch === true,
    isEventChart: raw.isEventChart === true,
    turnP: validHouse(raw.turnP, 3), turnT: validHouse(raw.turnT, 2),
    querentLon: typeof raw.querentLon === "string" ? raw.querentLon.slice(0, 80) : "",
    querentLat: typeof raw.querentLat === "string" ? raw.querentLat.slice(0, 80) : "",
    querentDate: typeof raw.querentDate === "string" ? raw.querentDate.slice(0, 40) : "",
    querentTime: typeof raw.querentTime === "string" ? raw.querentTime.slice(0, 40) : "",
    querentZone: typeof raw.querentZone === "string" ? raw.querentZone.slice(0, 40) : "",
    querentPlace: typeof raw.querentPlace === "string" ? raw.querentPlace.slice(0, 200) : "",
    activeView: typeof raw.activeView === "string" && ["grounding", "verdict", "sig", "perfection", "reception", "timing", "describe"].includes(raw.activeView) ? raw.activeView : "verdict",
    chartFocus: raw.chartFocus !== false, overlayPerfection: raw.overlayPerfection !== false,
    overlayAntiscia: raw.overlayAntiscia !== false, overlayTerms: raw.overlayTerms !== false, overlayStars: raw.overlayStars !== false,
  };
}

export function horaryResultOf(input: unknown): HoraryChartResult | null {
  const boxed = asRec(input);
  if (!Object.keys(boxed).length) return null;
  const candidate = boxed.result && typeof boxed.result === "object" ? asRec(boxed.result) : boxed;
  const innerChart = asRec(candidate.chart);
  if (Array.isArray(innerChart.objects)) return candidate as HoraryChartResult;
  const nestedChart = asRec(innerChart.chart);
  if (Array.isArray(nestedChart.objects)) return innerChart as HoraryChartResult;
  return null;
}

export function horaryText(v: unknown): string {
  if (typeof v === "string" && v.length) return v;
  if (typeof v === "number" && Number.isFinite(v)) return String(v);
  return "暂无数据";
}

export function horaryNum(v: unknown, digits = 1): string {
  return typeof v === "number" && Number.isFinite(v) ? v.toFixed(digits) : "暂无数据";
}
