import { baziGenderLabel, baziOriginalContextLines, baziOriginalLuckLines } from "../baziOriginalContext";
import type { FlowSelection } from "../BaZiLuckFlowPanel";
import {
  asBaZiParams,
  getBranchCell,
  getStemCell,
  isRecord,
  type BaZiFourColumns,
  type BaZiParamsInput,
  type BaZiPillarLike,
  type BaZiPillarNode,
  type BaZiResultData,
} from "../baziTypes";

/** Exact original BaZiAppInfoPanel.js NaYin element/element-chain rules. */
const NAYIN_EL_TOKEN: Record<string, string> = { 木: "wood", 火: "fire", 土: "earth", 金: "metal", 水: "water" };
const NAYIN_GEN: Record<string, string> = { 木: "火", 火: "土", 土: "金", 金: "水", 水: "木" };
const NAYIN_KE: Record<string, string> = { 木: "土", 火: "金", 土: "水", 金: "木", 水: "火" };

export function nayinElOf(text: string): string {
  return text ? text.charAt(text.length - 1) : "";
}

export function nayinRelate(a: string, b: string): string {
  if (!a || !b) return "";
  if (a === b) return "比和";
  if (NAYIN_GEN[a] === b) return "我生";
  if (NAYIN_KE[a] === b) return "我克";
  if (NAYIN_GEN[b] === a) return "生我";
  if (NAYIN_KE[b] === a) return "克我";
  return "";
}

export const nayinColor = (el: string) => "var(--horosa-bazi-" + (NAYIN_EL_TOKEN[el] || "earth") + ")";

export interface BaZiRelationNote {
  kind: "he" | "clash" | "xing";
  text: string;
}

export interface BaZiRelationSummary {
  natalList: BaZiRelationNote[];
  flowList: BaZiRelationNote[];
}

export function computeBaZiRelationSummary(
  four: BaZiFourColumns | null | undefined,
  flowSelection?: FlowSelection | null,
): BaZiRelationSummary {
  const cols: Array<{ label: string; stem: string; branch: string; isFlow?: boolean }> = [];
  if (!four) return { natalList: [], flowList: [] };
  const pushP = (label: string, p: BaZiPillarLike, isFlow = false) => {
    if (!isRecord(p)) return;
    const node = p as BaZiPillarNode;
    const stem = getStemCell(node);
    const branch = getBranchCell(node);
    if (stem || branch) cols.push({ label, stem, branch, isFlow });
  };
  pushP("年柱", four.year);
  pushP("月柱", four.month);
  pushP("日柱", four.day);
  pushP("时柱", four.time);
  if (flowSelection?.luckPillar) pushP("大运", flowSelection.luckPillar, true);
  if (flowSelection?.yearPillar) pushP("流年", flowSelection.yearPillar, true);

  const ganHe: [string, string, string][] = [["甲", "己", "合化土"], ["乙", "庚", "合化金"], ["丙", "辛", "合化水"], ["丁", "壬", "合化木"], ["戊", "癸", "合化火"]];
  const ganChong: [string, string][] = [["甲", "庚"], ["乙", "辛"], ["丙", "壬"], ["丁", "癸"]];
  const zhiHe: [string, string, string][] = [["子", "丑", "六合土"], ["寅", "亥", "六合木"], ["卯", "戌", "六合火"], ["辰", "酉", "六合金"], ["巳", "申", "六合水"], ["午", "未", "六合火"]];
  const zhiChong: [string, string][] = [["子", "午"], ["丑", "未"], ["寅", "申"], ["卯", "酉"], ["辰", "戌"], ["巳", "亥"]];
  const zhiHai: [string, string][] = [["子", "未"], ["丑", "午"], ["寅", "巳"], ["卯", "辰"], ["申", "亥"], ["酉", "戌"]];
  const zhiXing: [string, string][] = [["寅", "巳"], ["巳", "申"], ["申", "寅"], ["丑", "戌"], ["戌", "未"], ["未", "丑"], ["子", "卯"], ["辰", "辰"], ["午", "午"], ["酉", "酉"], ["亥", "亥"]];

  const natalList: BaZiRelationNote[] = [];
  const flowList: BaZiRelationNote[] = [];
  for (let i = 0; i < cols.length; i++) {
    for (let j = i + 1; j < cols.length; j++) {
      const a = cols[i];
      const b = cols[j];
      const target = a.isFlow || b.isFlow ? flowList : natalList;
      for (const [g1, g2, desc] of ganHe) {
        if ((a.stem === g1 && b.stem === g2) || (a.stem === g2 && b.stem === g1)) {
          target.push({ kind: "he", text: `${a.label}${a.stem} ↔ ${b.label}${b.stem} · 天干${desc}` });
        }
      }
      for (const [g1, g2] of ganChong) {
        if ((a.stem === g1 && b.stem === g2) || (a.stem === g2 && b.stem === g1)) {
          target.push({ kind: "clash", text: `${a.label}${a.stem} ↔ ${b.label}${b.stem} · 天干相冲` });
        }
      }
      for (const [z1, z2, desc] of zhiHe) {
        if ((a.branch === z1 && b.branch === z2) || (a.branch === z2 && b.branch === z1)) {
          target.push({ kind: "he", text: `${a.label}${a.branch} ↔ ${b.label}${b.branch} · ${desc}` });
        }
      }
      for (const [z1, z2] of zhiChong) {
        if ((a.branch === z1 && b.branch === z2) || (a.branch === z2 && b.branch === z1)) {
          target.push({ kind: "clash", text: `${a.label}${a.branch} ↔ ${b.label}${b.branch} · 地支六冲` });
        }
      }
      for (const [z1, z2] of zhiXing) {
        if ((a.branch === z1 && b.branch === z2) || (a.branch === z2 && b.branch === z1)) {
          target.push({ kind: "xing", text: `${a.label}${a.branch} ↔ ${b.label}${b.branch} · ${z1 === z2 ? "自刑" : "相刑"}` });
        }
      }
      for (const [z1, z2] of zhiHai) {
        if ((a.branch === z1 && b.branch === z2) || (a.branch === z2 && b.branch === z1)) {
          target.push({ kind: "xing", text: `${a.label}${a.branch} ↔ ${b.label}${b.branch} · 六害` });
        }
      }
    }
  }
  return { natalList, flowList };
}

export function buildBaZiNatalSnapshotLines(
  baziResult: BaZiResultData,
  chartName?: string,
  chartParams?: BaZiParamsInput,
): string[] {
  const nl = baziResult.nongli || {};
  const params = asBaZiParams(chartParams);
  const name = chartName || "命主命盘";
  const timeParams = params.date
    ? `${params.date} ${params.time || ""}`.trim()
    : nl.birth || "";
  const sex = baziGenderLabel(baziResult.gender ?? params.gender);
  const contextLines = baziOriginalContextLines(baziResult);
  const luckLines = baziOriginalLuckLines(baziResult)
    .filter((line) => !line.startsWith("· 起运：") && !line.startsWith("· 交运："));
  return [
    `盘名：${name}；时间参数：${timeParams || "暂无数据"}；命造：${sex === "未知" ? "暂无数据" : sex}`,
    ...(contextLines.length
      ? contextLines
      : ["· 四柱与宫柱：暂无数据（本盘未含四柱干支）"]),
    ...(baziResult.wuxingStat?.dayMaster?.verdict || Array.isArray(baziResult.wuxingStat?.scores)
      ? []
      : ["· 五行力量：暂无数据"]),
    ...(baziResult.gejuYongShen?.geju
      ? []
      : ["· 月令格局：暂无数据"]),
    ...(luckLines.length
      ? luckLines
      : ["· 大运：暂无数据（本盘未含起运岁数与运限）"]),
  ];
}
