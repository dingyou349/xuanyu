import { useCallback, useEffect, useRef, useState } from "react";
import { isMundaneCase } from "../../platform/mundane/mundaneCase";
import { momentKey, normalizeDateText, normalizeTimeText } from "../../platform/election";
import type { ElectionGeo } from "../../platform/election/electionNative";
import { stripDivinationClassical } from "../horary/useDivinationClassical";
import {
  MUNDANE_MAIN_PLANET_CN,
  MundaneBackendUnavailableError,
  PLANET_CN,
  PLANET_CN_V,
  PLANET_GLYPH,
  SIGN_KEYS,
  SIGNS,
  mundaneFactsOf,
} from "../../platform/mundane/index";
import type { MundaneCyclePreferences, MundaneCycleYears } from "../../platform/mundane/mundaneCycleSettings";

export type MundaneRecord = Record<string, unknown>;

export interface MundanePanelProps {
  /** 星盘数据（也接受 { result } 包装）。 */
  chart?: unknown;
  /** 年份（入宫 / 扫描 / 大合相 / 推运目标年）：缺省取当前年。 */
  year?: number;
  /** 时区串（如 '+08:00'）。 */
  zone?: string;
  /** 经度（数值）。 */
  lon?: number;
  /** 纬度（数值）。 */
  lat?: number;
  referenceLayout?: boolean;
  active?: boolean;
}

export interface MundaneDeclParallel {
  parallel?: unknown[];
  contraParallel?: Record<string, unknown[]>;
}

export interface MundaneChartResult {
  chart?: unknown;
  params?: MundaneRecord;
  declParallel?: MundaneDeclParallel;
  [key: string]: unknown;
}

export interface MundanePlanetFact {
  sign?: string;
  house?: number;
  lon?: number;
  [key: string]: unknown;
}

export interface MundaneHouseFact {
  sign?: string;
  planets?: string[];
  [key: string]: unknown;
}

export interface MundaneFactsMeta {
  ascSign?: string;
  ascDegree?: number;
  ascLon?: number;
  mcLon?: number;
  sect?: string;
  [key: string]: unknown;
}

export interface MundaneFacts {
  meta?: MundaneFactsMeta;
  planets?: Record<string, MundanePlanetFact | undefined>;
  houses?: Record<number, MundaneHouseFact | undefined>;
  [key: string]: unknown;
}

export interface MundaneCaseExtra extends MundaneRecord {
  cycleSettings?: MundaneRecord;
  cycleYears?: MundaneCycleYears;
  eventYear?: number;
  solunarYear?: number;
  vedicYear?: number;
  ingressTerm?: string;
  ingressMoment?: string;
  type?: string;
  tab?: string;
  rulesetKey?: string;
  orbScheme?: string;
  ingressRule?: string;
  solunarTypeKey?: string;
  solunarWeights?: string;
  solunarOrb?: number;
  vedicYearLen?: number;
  mhKind?: string;
  foundingYear?: number;
  regionTargetYear?: number;
  regionKey?: string;
  regionRecord?: MundaneRegionRecord;
  regionCandidate?: string;
  garbhaDate?: string;
  selectedMoment?: string;
  sarosFirstDate?: string;
}

export interface MundaneCaseSeed {
  result: MundaneChartResult;
  params: MundaneRecord;
  date: string;
  time: string;
  zone: string;
  lat: string;
  lon: string;
  extra: MundaneCaseExtra;
}

export interface MundaneTab {
  key: string;
  label: string;
}

export interface MundaneTypeItem {
  key: string;
  label: string;
}

export interface MundaneRulesetItem {
  key: string;
  label: string;
  short?: string;
}

export interface MundaneRulesetConfig {
  label: string;
  chorographyDataset: string;
  showOuterPlanets: boolean;
  orbScheme: string;
  ingressRule: string;
  [key: string]: unknown;
}

export interface MundaneIngressItem {
  term: string;
  label: string;
  signKey: string;
}

export interface MundaneSolunarTypeItem {
  key: string;
  cn: string;
}

export interface MundaneAngularityOrbItem {
  orb: number;
  cn: string;
}

export interface MundaneHoraryKindItem {
  key: string;
  cn: string;
}

export interface MundaneRegionRecord {
  cn: string;
  date: string;
  time?: string;
  zone: string;
  lon: string;
  lat: string;
  gpsLon?: number;
  gpsLat?: number;
  note?: string;
  [key: string]: unknown;
}

export interface MundaneRegionCandidate {
  key: string;
  label: string;
  time?: string;
  note?: string;
}

export interface MundaneCapital {
  cn: string;
  lat: string;
  lon: string;
  gpsLat: number;
  gpsLon: number;
}

export interface MundaneScanRow {
  localTime?: string;
  sign?: string;
  eclipseType?: string;
  phase?: string;
  kind?: string;
  [key: string]: unknown;
}

export interface MundaneSeasonalSeedEntry {
  time?: string;
  [key: string]: unknown;
}

export type MundaneSeasonalSeed = Record<string, MundaneSeasonalSeedEntry | undefined>;

export interface MundaneEclipseDetail {
  err?: unknown;
  durationHours?: number;
  influence?: number | string;
  influenceUnit?: string;
  [key: string]: unknown;
}

export interface MundanePatternItem {
  type: string;
  apex?: string;
  sign?: string;
  points?: unknown[];
  [key: string]: unknown;
}

export interface MundanePatternsResult {
  patterns: MundanePatternItem[];
  [key: string]: unknown;
}

export interface MundaneSolarReturnRow {
  solarReturn?: { datetime?: string };
  solarAsc?: { sign?: string; signlon?: number; lon?: number };
  lunarReturn?: { datetime?: string };
  [key: string]: unknown;
}

export interface MundaneSecondaryPosition {
  id?: string;
  sign?: string;
  signlon?: number;
  lon?: number;
}

export interface MundaneSecondaryAspect {
  a?: string;
  b?: string;
  aspect: number;
  orb?: number;
}

export interface MundaneSecondaryResult {
  method?: string;
  positions?: MundaneSecondaryPosition[];
  aspectsToNatal?: MundaneSecondaryAspect[];
  [key: string]: unknown;
}

export interface MundaneNavanayakaOffice {
  key: string;
  cn: string;
  cnVariant?: string;
  lord?: string;
  moment?: string;
  domain: string;
}

export interface MundaneNavanayakaData {
  offices: MundaneNavanayakaOffice[];
  readings: string[];
}

export interface MundaneBarbaultPoint {
  year: number;
  month: number;
  index: number;
}

export interface MundaneBarbaultResult {
  points: MundaneBarbaultPoint[];
  [key: string]: unknown;
}

export interface MundaneGreatConjRow {
  year: number;
  deg?: number;
  sign?: string;
  element?: string;
  note?: string;
  [key: string]: unknown;
}

export interface MundaneRectificationRow {
  year: number;
  asc: number;
  hits: string[];
}

export interface MundaneLoadedEvent {
  moment: string;
  zone: string;
  lat: string;
  lon: string;
  frame: string;
}

export interface MundaneGeo {
  zone: string;
  lon: string | number | null;
  lat: string | number | null;
  gpsLon?: number;
  gpsLat?: number;
  hsys?: number;
  zodiacal?: number;
  siderealAyanamsa?: string;
  userAyanT0?: number;
  userAyanDeg?: number;
  tradition?: number;
  backendOverrides?: Record<string, unknown>;
}

export interface MundaneBackendTask<T> {
  busy: boolean;
  err: string;
  data: T | null;
  run: (job: (isCurrent: () => boolean) => Promise<T>) => Promise<void>;
  invalidate: () => void;
}

export interface MundaneAscendingRuler {
  signKey: string;
  signCn: string;
  modality: string;
  rulerKey: string;
  rulerCn: string;
}

export type MundaneCycleSettingsSetter = (next: MundaneCyclePreferences) => void;

export {
  BE_HINT,
  asRecord,
  ascendingRulerOf,
  caseYear,
  coordinateValue,
  glyphOf,
  mundaneFrameKey,
  mundaneValueOf,
  pcn,
  pcnV,
  readMundaneCaseSeed,
  signCnOf,
  unwrapResult,
  useBackendTask,
} from "./mundaneHelpers";
