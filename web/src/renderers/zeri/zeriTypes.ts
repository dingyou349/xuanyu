import type { Chart } from "../../types";
import type { ZeriSavedSearchRange } from "../../platform/zeri/zeriCase";

export type ZeriRecord = Record<string, unknown>;

export function isZeriRecord(value: unknown): value is ZeriRecord {
  return Boolean(value && typeof value === "object" && !Array.isArray(value));
}

export function asZeriRecord(value: unknown): ZeriRecord | null {
  return isZeriRecord(value) ? value : null;
}

export function zeriErrorMessage(error: unknown, fallback = "操作失败"): string {
  if (error instanceof Error && error.message) return error.message;
  if (isZeriRecord(error) && typeof error.message === "string" && error.message) return error.message;
  if (typeof error === "string" && error) return error;
  return fallback;
}

export function isAbortError(error: unknown): boolean {
  if (error instanceof Error) return error.name === "AbortError";
  return isZeriRecord(error) && error.name === "AbortError";
}

export interface ZeriSelectOption {
  value: string | number;
  label: string;
  disabled?: boolean;
}

export interface ZeriConditionFieldSpec {
  key: string;
  kind?: string;
  label?: string;
  hint?: string;
  min?: number;
  max?: number;
  step?: number;
  options?: ZeriSelectOption[];
  showIf?: (params: ZeriRecord) => boolean;
  resetsByValue?: Record<string, ZeriRecord>;
}

export interface ZeriChartParamsLike {
  date?: string;
  time?: string;
  zone?: string | number;
  latitude?: number | string;
  longitude?: number | string;
  lat?: number | string;
  lon?: number | string;
  gpsLat?: number | string;
  gpsLon?: number | string;
  lonDms?: string;
  cityName?: string;
  place?: string;
  pos?: string;
  name?: string;
  gender?: string | number;
  chartnum?: number | string;
  hsys?: number | string;
  zodiacal?: number | string;
  siderealAyanamsa?: string;
  indiaAyanamsa?: string;
  indiaNodeType?: string;
  indiaHsys?: number | string;
  doubingSu28?: number | string;
  guolaoNodeType?: string;
  guolaoNodeMode?: string;
  guolaoLilithType?: string;
  chartStyle?: string;
  after23NewDay?: number | boolean;
  lateZiHourUseNextDay?: number | boolean;
  question?: string;
  paiPanType?: number;
  qijuMethod?: string;
  school?: string;
  options?: ZeriRecord;
}

export interface ZeriChartLike {
  kind?: string;
  name?: string;
  recordType?: string;
  params?: ZeriChartParamsLike | ZeriRecord;
  result?: unknown;
  settings?: ZeriRecord;
  coreVersion?: string;
  calculatedAt?: string;
}

export type ZeriChartInput = ZeriChartLike | Chart | ZeriRecord | null | undefined;

export function chartOwnParams(chart: ZeriChartInput): ZeriChartParamsLike & ZeriRecord {
  const rec = asZeriRecord(chart);
  const params = asZeriRecord(rec?.params);
  return (params ?? {}) as ZeriChartParamsLike & ZeriRecord;
}

export function chartParamsOf(chart: ZeriChartInput): ZeriChartParamsLike & ZeriRecord {
  const rec = asZeriRecord(chart);
  const direct = asZeriRecord(rec?.params);
  if (direct) return direct as ZeriChartParamsLike & ZeriRecord;
  const res = asZeriRecord(rec?.result);
  const nested = asZeriRecord(res?.params);
  return (nested ?? {}) as ZeriChartParamsLike & ZeriRecord;
}

export function chartResultRecord(chart: ZeriChartInput): ZeriRecord | null {
  const rec = asZeriRecord(chart);
  return asZeriRecord(rec?.result);
}

// ─────────────────────── Scan / Explain / RPC ───────────────────────

export interface ZeriAbortSignalLike {
  readonly aborted: boolean;
  addEventListener?: (...args: unknown[]) => void;
}

export interface ZeriAbortHandle {
  signal: AbortSignal | ZeriAbortSignalLike;
  abort: () => void;
}

export interface ZeriGeoParams {
  zone: string;
  lat: number | undefined;
  lon: string | number | undefined;
  gpsLat: number | undefined;
  gpsLon: number | undefined;
  pos: string;
  ad: number;
  gender: number;
}

export interface ZeriScanRowBase {
  start: string;
  end: string;
  pick?: string;
  pickEnd?: string;
  durationMin?: number;
  days?: number;
  [key: string]: unknown;
}

export interface ZeriScanProgress {
  done: number;
  total: number;
  hits: number;
  partial?: ZeriScanRowBase[];
}

export interface ZeriScanRunArgs {
  cfg: ZeriSavedSearchRange | { startDate: string; endDate: string; startTime?: string; endTime?: string };
  geoParams: ZeriGeoParams;
  options: ZeriRecord;
  tree: unknown;
  signal?: AbortSignal | ZeriAbortSignalLike;
  onProgress?: (progress: ZeriScanProgress | null | undefined) => void;
}

export interface ZeriScanRunResult {
  intervals?: ZeriScanRowBase[];
  truncated?: boolean;
  [key: string]: unknown;
}

export interface ZeriExplainArgs {
  cfg: ZeriSavedSearchRange;
  geoParams: ZeriGeoParams;
  options: ZeriRecord;
  tree: unknown;
  t: string;
}

export interface ZeriExplainNode {
  kind?: string;
  op?: string;
  type?: string;
  pass?: boolean;
  actual?: unknown;
  children?: ZeriExplainNode[];
  [key: string]: unknown;
}

export interface ZeriExplainResult {
  tree?: ZeriExplainNode | null;
  err?: string;
  stats?: {
    evalPoints?: number;
    leafCount?: number;
    suMode?: number;
    [key: string]: unknown;
  };
  [key: string]: unknown;
}

export interface ZeriExplainEntry {
  loading?: boolean;
  tree?: ZeriExplainNode | null;
  err?: string;
}

export interface ZeriUniversalRpcResponse<T = ZeriRecord> {
  ResultCode?: number;
  Result?: (T & { err?: string; detail?: string }) | null;
  completeQizhengElectionScanAvailable?: boolean;
  [key: string]: unknown;
}

export interface ZeriNativeChartResponse {
  result?: ZeriRecord | null;
  [key: string]: unknown;
}

// ─────────────────────── Technique Domain Shapes ───────────────────────

export interface ZeriHuangliDay {
  solar?: { ymd?: string; week?: string };
  lunar?: { text?: string; yearGZ?: string; monthGZ?: string; dayGZ?: string };
  jianchu?: { name?: string; jx?: string };
  xiu?: { name?: string; xiang?: string; luck?: string };
  tianshen?: { type?: string; name?: string; luck?: string };
  yi?: string[];
  ji?: string[];
  chong?: { desc?: string; sha?: string };
  pengzu?: { gan?: string; zhi?: string };
  jishen?: string[];
  xiongsha?: string[];
  liuyao?: string;
  yuexiang?: string;
  hou?: string;
}

export interface ZeriIndiaCelestialItem {
  id: string;
  lon: number;
  [key: string]: unknown;
}

export interface ZeriIndiaPanchanga {
  tithi?: { name?: string; paksha?: string; index?: number | string };
  vara?: { label?: string; name?: string; lord?: { label?: string; id?: string } };
  nakshatra?: { name?: string; label?: string; pada?: number | string; lord?: string };
  yoga?: { name?: string; index?: number | string };
  karana?: { name?: string; index?: number | string };
}

export interface ZeriIndiaMuhurta {
  birthMuhurta?: { index?: number | string; name?: string; nameEn?: string; period?: string; nature?: string };
  panchaka?: { typeLabel?: string; remainder?: number | string; note?: string };
  abhijit?: { auspicious?: boolean; muhurtaIndex?: number | string; note?: string };
  sunrise?: string;
  sunset?: string;
}

export interface ZeriIndiaScanInterval {
  start?: string;
  end?: string;
  pick?: string;
  [key: string]: unknown;
}

export interface ZeriIndiaScanResult {
  intervals?: ZeriIndiaScanInterval[];
  truncated?: boolean;
  stats?: { evalPoints?: number; ayanamsa?: string };
  [key: string]: unknown;
}

export interface ZeriQizhengMinuteRow {
  start?: string;
  end?: string;
  pick?: string;
  [key: string]: unknown;
}

export interface ZeriQizhengScanResult {
  intervals?: ZeriScanRowBase[];
  minuteRows?: ZeriQizhengMinuteRow[];
  truncated?: boolean;
  stats?: { evalPoints?: number; [key: string]: unknown };
  [key: string]: unknown;
}

export interface ZeriQimenCellLike {
  palaceNum: number;
  palaceName?: string;
  isZhiFu?: boolean;
  isZhiShi?: boolean;
  hasJiXing?: boolean;
  hasRuMu?: boolean;
  hasMenPo?: boolean;
  hasKongWang?: boolean;
  isYiMa?: boolean;
  god?: string;
  tianXing?: string;
  door?: string;
  tianGan?: string;
  diGan?: string;
}

export interface ZeriQimenWangShuaiPalace {
  palaceNum: number;
  palaceName?: string;
  star?: string;
  starWangShuai?: string;
  door?: string;
  doorWangShuai?: string;
  tianGan?: string;
  tianGanWangShuai?: string;
  diGan?: string;
  diGanWangShuai?: string;
}

export interface ZeriTaiyiPalaceItem {
  name?: string;
}

export interface ZeriTaiyiPalaceCell {
  palace: string;
  items?: Array<ZeriTaiyiPalaceItem | string>;
}

export interface ZeriZiweiStarLike {
  name?: string;
  sihua?: string;
}

export interface ZeriZiweiHouseLike {
  name?: string;
  ganzi?: string;
  isLife?: boolean;
  isBody?: boolean;
  starsMain?: ZeriZiweiStarLike[];
  [key: string]: unknown;
}

export interface ZeriZiweiPillarLike {
  ganzi?: string;
  ganZhi?: string;
}

export interface ZeriZiweiPanLike {
  fourColumns?: Record<string, ZeriZiweiPillarLike | undefined>;
  houses?: ZeriZiweiHouseLike[];
  lifeHouseIndex: number;
  bodyHouseIndex: number;
  wuxingJuText?: string;
  lifeMaster?: string;
  bodyMaster?: string;
  yearGan?: string;
  yearZi?: string;
  timeZi?: string;
  birthSihua?: Record<string, string | undefined>;
  zidou?: string;
  doujun?: string;
  quanshuHai?: boolean;
  anchorMD?: { m?: number; d?: number; leap?: boolean; yg?: string };
  nongli?: {
    year?: string | number;
    month?: string;
    day?: string;
    leap?: boolean;
    jieqi?: string;
    jiedelta?: string;
    yearGZByLunar?: string;
    [key: string]: unknown;
  };
  dualAlt?: ZeriZiweiPanLike;
  [key: string]: unknown;
}
