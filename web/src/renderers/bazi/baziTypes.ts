import type { NativeBaziFlowRow } from "./baziNativeFlowBridge";
import type { WuxingStrengthResult } from "./baziWuxing";
import type { GejuYongShenResult } from "./baziGejuYongShen";

export type UnknownRecord = Record<string, unknown>;

export function isRecord(value: unknown): value is UnknownRecord {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function asRecord(value: unknown): UnknownRecord | undefined {
  return isRecord(value) ? value : undefined;
}

export function asString(value: unknown): string {
  return typeof value === "string" ? value : "";
}

export function asStringArray(value: unknown): string[] {
  return Array.isArray(value)
    ? value.filter((item): item is string => typeof item === "string" && item.length > 0)
    : [];
}

export interface BaZiGuaInfo {
  name?: string;
  abrname?: string;
  desc?: string;
  url?: string;
  yao?: readonly number[];
}

export interface BaZiStemBranchNode {
  cell?: string;
  element?: string;
  polar?: string;
  relative?: string;
  gua?: BaZiGuaInfo;
  shenSha?: string[];
  goodGods?: string[];
  neutralGods?: string[];
  badGods?: string[];
  taisuiGods?: string[];
}

export interface BaZiStarCharger {
  name?: string;
  luck?: string;
  event?: string;
}

export interface BaZiPillarNode {
  ganzi?: string;
  ganZhi?: string;
  stem?: BaZiStemBranchNode | string;
  branch?: BaZiStemBranchNode | string;
  stemRel?: string;
  branchRel?: string;
  stemInBranch?: BaZiStemBranchNode[];
  naying?: string;
  naYin?: string;
  nayingPhase?: string;
  ganziPhase?: string;
  xunEmpty?: string;
  shenSha?: string[];
  goodGods?: string[];
  neutralGods?: string[];
  badGods?: string[];
  gua64?: BaZiGuaInfo;
  huGua?: BaZiGuaInfo;
  tongGua?: BaZiGuaInfo;
  starCharger?: BaZiStarCharger;
  rawDirect?: BaZiPillarNode;
  flowMonths?: NativeBaziFlowRow[];
  zhi?: string;
  relative?: string;
  year?: number;
  month?: number;
  day?: number;
  label?: string;
  term?: string;
  dateLabel?: string;
  date?: string;
  id?: string;
}

export interface BaZiMing12Node {
  zhi?: string;
}

export interface BaZiRelationItemNode {
  cell?: string;
  zhu?: string;
}

export type BaZiRelationGroupMap = Record<string, unknown>;

export interface BaZiFourColumns {
  year?: BaZiPillarNode;
  month?: BaZiPillarNode;
  day?: BaZiPillarNode;
  time?: BaZiPillarNode;
  tai?: BaZiPillarNode;
  ming?: BaZiPillarNode;
  shen?: BaZiPillarNode;
  ming12?: BaZiMing12Node;
  tianyiSchool?: string;
  ganHe?: BaZiRelationGroupMap;
  ganCong?: BaZiRelationGroupMap;
  ziHe6?: BaZiRelationGroupMap;
  ziHe3?: BaZiRelationGroupMap;
  ziHui?: BaZiRelationGroupMap;
  ziXing?: BaZiRelationGroupMap;
  ziCong?: BaZiRelationGroupMap;
  ziCuan?: BaZiRelationGroupMap;
  ziPo?: BaZiRelationGroupMap;
}

export type BaZiPillarKey = "year" | "month" | "day" | "time" | "tai" | "ming" | "shen";

export function getFourPillar(
  four: BaZiFourColumns | null | undefined,
  key: BaZiPillarKey,
): BaZiPillarNode | undefined {
  return four?.[key];
}

export interface BaZiNongLi {
  year?: string | number;
  month?: string | number;
  day?: string | number;
  leap?: boolean;
  date?: string;
  birth?: string;
  clockTime?: string;
  solarTime?: string;
  jiedelta?: string;
  chef?: string;
  shengXiaoLichun?: string;
  shengXiaoLunar?: string;
}

export interface BaZiGong12Slot {
  干?: { name?: string };
  支?: { name?: string };
}

export type BaZiGong12Map = Record<string, BaZiGong12Slot | undefined>;

export interface BaZiDirectionEntry {
  startYear?: number | string;
  endYear?: number | string;
  age?: number | string;
  ganzi?: string;
  ganZhi?: string;
  stem?: BaZiStemBranchNode | string;
  branch?: BaZiStemBranchNode | string;
  mainDirect?: BaZiPillarNode;
  subDirect?: BaZiPillarNode[];
  gong12GodDirect?: BaZiGong12Map;
  gong12God?: BaZiGong12Map[];
}

export interface BaZiSmallDirectionEntry {
  year?: number | string;
  age?: number | string;
  direct?: BaZiPillarNode;
  yearGanzi?: BaZiPillarNode | string;
  ganzi?: string;
  stem?: BaZiStemBranchNode | string;
  branch?: BaZiStemBranchNode | string;
}

export interface BaZiMangPaiCell {
  label: string;
  role: string;
  gan?: string;
  zhi?: string;
  ganGod?: string;
  zhiGod?: string;
}

export interface BaZiMangPaiZuoGong {
  from: string;
  to: string;
  kind: string;
  text?: string;
}

export interface BaZiMangPaiData {
  cells?: BaZiMangPaiCell[];
  zuogong?: BaZiMangPaiZuoGong[];
  feishen?: string[];
  note?: string;
}

export interface BaZiFenYeSegment {
  gan: string;
  pos: string;
  start?: number;
  days?: number;
}

export interface BaZiFenYeData {
  versionLabel?: string;
  daysAfterJie?: number | string;
  ruler?: BaZiFenYeSegment;
  segments?: BaZiFenYeSegment[];
}

export interface BaZiTiaoHouData {
  school: string;
  version: string;
  climate: string;
  monthZhi: string;
  yong: string[];
  primary: string;
}

export interface BaZiZaGeItem {
  name: string;
  cond?: string;
  quality?: string;
  broken?: string[];
  note?: string;
}

export interface BaZiXiangShen {
  how: string;
  gan: string;
  el: string;
}

export interface BaZiResultData {
  fourColumns?: BaZiFourColumns;
  fourPillars?: Record<string, BaZiPillarNode | undefined>;
  pillars?: Record<string, BaZiPillarNode | undefined>;
  gender?: string | number;
  nongli?: BaZiNongLi;
  direction?: BaZiDirectionEntry[];
  dayun?: BaZiDirectionEntry[];
  smallDirection?: BaZiSmallDirectionEntry[];
  wuxingStat?: WuxingStrengthResult;
  gejuYongShen?: GejuYongShenResult;
  fenYe?: BaZiFenYeData;
  mangpai?: BaZiMangPaiData;
  tiaohou?: string[];
  directInfo?: string;
  directTime?: string;
  directAge?: number | string;
  dayMaster?: string | { stem?: string };
  bazi?: BaZiResultData;
}

export type BaZiResultInput = BaZiResultData | UnknownRecord | null | undefined;

export function asBaZiResult(input: BaZiResultInput): BaZiResultData {
  return isRecord(input) ? (input as BaZiResultData) : {};
}

export interface BaZiChartParams {
  date?: string;
  time?: string;
  zone?: string;
  latitude?: number;
  longitude?: number;
  lat?: number | string;
  lon?: number | string;
  cityName?: string;
  place?: string;
  gender?: string | number;
  timeAlg?: number;
  techniqueScope?: string;
  options?: UnknownRecord;
}

export type BaZiParamsInput = BaZiChartParams | UnknownRecord | null | undefined;

export function asBaZiParams(input: BaZiParamsInput): BaZiChartParams {
  return isRecord(input) ? (input as BaZiChartParams) : {};
}

export interface BaZiLuckPillar {
  ganzi: string;
  stem: string;
  branch: string;
  stemRel: string;
  branchRel: string;
  naYin: string;
  rawDirect: BaZiPillarNode;
}

export interface BaZiYearFlowItem {
  id: string;
  year: number;
  age: number;
  ganzi: string;
  stem: string;
  branch: string;
  stemRel: string;
  branchRel: string;
  naYin: string;
  pillar: BaZiLuckPillar;
  smallPillar: BaZiLuckPillar;
  liunianPillar: BaZiLuckPillar;
  rawDirect: BaZiPillarNode;
}

export interface BaZiLuckListItem {
  id: string;
  type: "small" | "direct";
  top: string;
  sub: string;
  ganzi: string;
  labelOnly?: string[];
  stem?: string;
  branch?: string;
  stemRel?: string;
  branchRel?: string;
  naYin?: string;
  startYear: number;
  age: number;
  pillar: BaZiLuckPillar | null;
  rawDirect: BaZiPillarNode;
  subYears: BaZiYearFlowItem[];
}

export interface BaZiFlowBaseRow {
  year: number;
  month?: number;
  day?: number;
  ganzi: string;
  stem: string;
  branch: string;
  stemRel: string;
  branchRel: string;
  naYin: string;
  rawDirect: NativeBaziFlowRow;
}

export interface BaZiFormattedMonthRow extends BaZiFlowBaseRow {
  id: string;
  term: string;
  dateLabel: string;
  date?: string;
}

export interface BaZiFormattedDayRow extends BaZiFlowBaseRow {
  id: string;
  label: string;
  date?: string;
}

export interface BaZiFormattedHourRow extends BaZiFlowBaseRow {
  id: string;
  label: string;
  index: number;
  hour?: number;
  hourIdx?: number;
  xunEmpty: string;
}

export type BaZiPillarLike =
  | BaZiPillarNode
  | BaZiLuckPillar
  | BaZiYearFlowItem
  | BaZiLuckListItem
  | BaZiFormattedMonthRow
  | BaZiFormattedDayRow
  | BaZiFormattedHourRow
  | UnknownRecord
  | string
  | null
  | undefined;

export function getStemNode(pillar: BaZiPillarNode | null | undefined): BaZiStemBranchNode | undefined {
  if (!pillar) return undefined;
  return isRecord(pillar.stem) ? (pillar.stem as BaZiStemBranchNode) : undefined;
}

export function getBranchNode(pillar: BaZiPillarNode | null | undefined): BaZiStemBranchNode | undefined {
  if (!pillar) return undefined;
  return isRecord(pillar.branch) ? (pillar.branch as BaZiStemBranchNode) : undefined;
}

export function getStemCell(pillar: BaZiPillarNode | null | undefined): string {
  if (!pillar) return "";
  if (typeof pillar.stem === "string") return pillar.stem;
  return pillar.stem?.cell || pillar.ganzi?.charAt(0) || pillar.ganZhi?.charAt(0) || "";
}

export function getBranchCell(pillar: BaZiPillarNode | null | undefined): string {
  if (!pillar) return "";
  if (typeof pillar.branch === "string") return pillar.branch;
  return pillar.branch?.cell || pillar.ganzi?.charAt(1) || pillar.ganZhi?.charAt(1) || "";
}

export function getPillarGanziText(pillar: unknown): string {
  if (typeof pillar === "string") return pillar;
  if (!isRecord(pillar)) return "";
  const node = pillar as BaZiPillarNode;
  return (
    node.ganzi ||
    node.ganZhi ||
    [
      typeof node.stem === "string" ? node.stem : node.stem?.cell || "",
      typeof node.branch === "string" ? node.branch : node.branch?.cell || "",
    ]
      .filter(Boolean)
      .join("")
  );
}
