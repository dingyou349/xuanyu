import { canonicalSourceValue } from "../../ai/sourceIdentity";
import { getSession, getSessionGeneration } from "../../api";
import { parseCoordinateDegrees, type TimePlaceValue as DraftMoment } from "@/components/time/TimePlaceControls";
import {
  BAGUA_LIST,
  TONGSHEFA_SELECTION_KEYS,
  normalizeTongSheFaSelection,
  type TongSheFaSelection,
} from "../../platform/tongshefa/compute";

export type { DraftMoment };

export const TABS = [
  { key: "observe32", label: "三十二观" },
  { key: "sanjie", label: "三界" },
  { key: "yaowei", label: "爻位" },
  { key: "najia", label: "纳甲筮法" },
] as const;

export type TongSheFaTabKey = (typeof TABS)[number]["key"];

export const MATRIX_TABS = [
  { value: "base", label: "本卦" },
  { value: "opposite", label: "错亲" },
  { value: "mutual", label: "互潜" },
] as const;

export type MobileMatrix = (typeof MATRIX_TABS)[number]["value"];

export interface TongSheFaBagua {
  key: string;
  symbol: string;
  cname: string;
  name: string;
  value: number[];
}

export interface TongSheFaGuaInfo {
  name?: string;
  value?: number[];
  house?: { name?: string; elem?: string };
}

export interface TongSheFaHex {
  name?: string;
  gua?: TongSheFaGuaInfo;
  upper?: TongSheFaBagua;
  lower?: TongSheFaBagua;
  lines: number[];
}

export interface TongSheFaLineInfo {
  pattern: string;
  branch?: string;
  elem?: string;
  shiYing?: string;
  ownRel?: string;
}

export interface TongSheFaPatternDetail {
  from: number;
  to: number;
  branchPair?: string;
  status: string;
}

export interface TongSheFaBigPattern {
  type: string;
  details?: TongSheFaPatternDetail[];
}

export interface TongSheFaRiseAttack {
  from: number;
  targets: number[];
}

export interface TongSheFaYaoChange {
  line: number;
  changed: boolean;
}

export interface TongSheFaModel {
  selected: Record<string, string>;
  taiyin: TongSheFaBagua;
  taiyang: TongSheFaBagua;
  shaoyang: TongSheFaBagua;
  shaoyin: TongSheFaBagua;
  baseLeft: TongSheFaHex;
  baseRight: TongSheFaHex;
  mutualLeft: TongSheFaHex;
  mutualRight: TongSheFaHex;
  oppositeLeft: TongSheFaHex;
  oppositeRight: TongSheFaHex;
  leftElem: string;
  rightElem: string;
  leftLines: TongSheFaLineInfo[];
  rightLines: TongSheFaLineInfo[];
  leftHouseLabel: string;
  rightHouseLabel: string;
  mainRelation: string;
  mainRelationLabel: string;
  leftBigPattern?: TongSheFaBigPattern | null;
  rightBigPattern?: TongSheFaBigPattern | null;
  leftRise?: TongSheFaRiseAttack[];
  rightRise?: TongSheFaRiseAttack[];
  yaoChanges: TongSheFaYaoChange[];
  baguaPicked: TongSheFaBagua[];
}

export interface TongSheFaChartObject {
  name?: string;
  coreVersion?: string;
  calculatedAt?: string;
  params?: Record<string, unknown>;
  result?: Record<string, unknown>;
}

export const POSITION_OPTIONS = (BAGUA_LIST as TongSheFaBagua[]).map(({ key, symbol, cname, name }) => ({
  value: key,
  label: `${symbol}${cname}（${name}）`,
  shortLabel: `${symbol} ${name}${cname}`,
}));

export function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : {};
}

export function readChartObject(chart: unknown): TongSheFaChartObject | null {
  if (!chart || typeof chart !== "object" || Array.isArray(chart)) return null;
  return chart as TongSheFaChartObject;
}

/** chart 参数 → 起局输入（表单 options 优先，其次顶层旧参数；兼容 params.selection 存档结构）。 */
export function selectionFromChart(chart: unknown): TongSheFaSelection {
  const chartObj = readChartObject(chart);
  const params = asRecord(chartObj?.params);
  const options = asRecord(params.options);
  const base = normalizeTongSheFaSelection(params.selection);
  const merged: Record<string, unknown> = { ...base };
  for (const key of TONGSHEFA_SELECTION_KEYS) {
    const value = options[key] !== undefined ? options[key] : params[key];
    if (value !== undefined) merged[key] = value;
  }
  return normalizeTongSheFaSelection(merged);
}

export function selectionKeyOf(selection: TongSheFaSelection): string {
  return TONGSHEFA_SELECTION_KEYS.map((key) => selection[key]).join("|");
}

export function momentFromChart(chart: unknown): DraftMoment {
  const params = asRecord(readChartObject(chart)?.params);
  return {
    date: String(params.date || ""),
    time: String(params.time || ""),
    zone: String(params.zone || ""),
    latitude: parseCoordinateDegrees(params.latitude ?? params.lat, "latitude"),
    longitude: parseCoordinateDegrees(params.longitude ?? params.lon, "longitude"),
    cityName: String(params.cityName || params.place || ""),
  };
}

/**
 * 工作台草稿（切换子技法 / 收起面板后保留卦象与占问时地）。
 * 键由「账号 + 会话世代 + chart 参数」派生，换另一盘时自然不命中。
 */
export interface TongSheFaDraft {
  selection: TongSheFaSelection;
  moment: DraftMoment;
  detailTab: TongSheFaTabKey;
  showMatrixBorder: boolean;
  mobileMatrix: MobileMatrix;
}

const workbenchDrafts = new Map<string, TongSheFaDraft>();

export function clearTongSheFaDrafts(): void {
  workbenchDrafts.clear();
}

export function getRememberedDraft(key: string | null): TongSheFaDraft | undefined {
  return key ? workbenchDrafts.get(key) : undefined;
}

export function draftKeyForChart(chart: unknown): string | null {
  const chartObj = readChartObject(chart);
  if (!chartObj?.params || typeof chartObj.params !== "object") return null;
  const params = asRecord(chartObj.params);
  const result = asRecord(chartObj.result);
  return canonicalSourceValue({
    account: getSession()?.user?.id || "",
    generation: getSessionGeneration(),
    date: params.date,
    time: params.time,
    zone: params.zone,
    latitude: params.latitude ?? params.lat,
    longitude: params.longitude ?? params.lon,
    gender: params.gender,
    name: chartObj.name,
    selection: selectionFromChart(chartObj),
    caseId: result.snapshot && result.selection ? chartObj.calculatedAt : null,
  });
}

export function rememberDraft(key: string | null, draft: TongSheFaDraft): void {
  if (!key) return;
  workbenchDrafts.delete(key);
  workbenchDrafts.set(key, draft);
  while (workbenchDrafts.size > 4) {
    const oldest = workbenchDrafts.keys().next().value;
    if (oldest !== undefined) workbenchDrafts.delete(oldest);
  }
}
