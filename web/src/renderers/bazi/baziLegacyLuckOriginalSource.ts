import { Solar } from "lunar-javascript";
import { filterBaziShenShaByGroups } from "./baziShenShaGroupsSource";
import type { BaZiOpt } from "./settings/baziSettingsConstants";
import {
  asBaZiResult,
  getPillarGanziText,
  isRecord,
  type BaZiGong12Map,
  type BaZiResultInput,
  type BaZiStemBranchNode,
} from "./baziTypes";

/**
 * PC dateStrSafe.js addDisplayYears: display chronology has no year zero.
 * Keep all year arithmetic in display-year coordinates, not JS Date.
 */
export function addLegacyDisplayYears(year: unknown, offset: number): number {
  const y = Number(year), k = Number(offset);
  if (!Number.isFinite(y) || !Number.isInteger(y) || y === 0 ||
      !Number.isFinite(k) || !Number.isInteger(k)) return NaN;
  const astroYear = y < 0 ? y + 1 : y;
  const result = astroYear + k;
  return result <= 0 ? result - 1 : result;
}
/** PC baziAgeText.js: source age is nominal; real-age style subtracts 1. */
export function legacyAgeText(age: unknown, style?: "nominal" | "real"): string {
  if (age === null || age === undefined || age === "" || !Number.isFinite(Number(age))) return "";
  const n = Number(age);
  if (!style) return `${n}周岁`;
  return style === "real" ? `${Math.max(0, n - 1)}周岁` : `${n}岁`;
}
export function legacyStemBranchText(node: BaZiStemBranchNode | string | null | undefined): string {
  if (!node || typeof node === "string") return "";
  const polar: Record<string,string> = { Positive:"阳",Negative:"阴" };
  const element: Record<string,string> = { Wood:"木",Fire:"火",Earth:"土",Metal:"金",Water:"水" };
  const relative: Record<string,string> = {
    "才":"偏财","财":"正财","伤":"伤官","食":"食神","杀":"七杀",
    "官":"正官","印":"正印","枭":"偏印","比":"比肩","劫":"劫财","日元":"日元",
  };
  return (node.polar ? polar[node.polar] || "" : "") + (node.cell || "") + (node.element ? element[node.element] || "" : "") +
    (node.relative ? "•" + (relative[node.relative] || node.relative) : "");
}
/** Original starChargerLazy.js derives birth month/day from bazi.nongli.birth. */
export function legacyBirthMonthDay(bazi: BaZiResultInput): {month?:number;day?:number} {
  const birth=asBaZiResult(bazi).nongli?.birth;
  const match=typeof birth === "string" ? birth.match(/^\s*[-+]?\d+-(\d{1,2})-(\d{1,2})/) : null;
  if (!match) return {};
  const month=Number(match[1]),day=Number(match[2]);
  return {month,day};
}
export type LegacyStarCharger={name?:string;luck?:string;event?:string};
/** Equivalent to original baziLunarLocal.js safeSolarAtYearMD + makeStarChargerFromSolar.
 * Do not invent a star if the original Solar oracle cannot compute it.
 */
export function legacyStarCharger(
  raw:unknown, year:unknown, birthMonth?:number, birthDay?:number,
): LegacyStarCharger {
  if (isRecord(raw)) return raw as LegacyStarCharger;
  const y=Number(year);
  if (!Number.isFinite(y) || !Number.isInteger(y) || y===0) return {};
  const month=Number.isFinite(birthMonth) ? birthMonth! : 7;
  const day=Number.isFinite(birthDay) ? birthDay! : 1;
  try {
    let solar: ReturnType<typeof Solar.fromYmd> | null = null;
    for (let d=day;d>=1;d--) {
      try { solar=Solar.fromYmd(y,month,d);break; } catch {/* leap day retry */ }
    }
    if (!solar) solar=Solar.fromYmd(y,7,1);
    const lunar=solar.getLunar();
    const name=lunar?.getXiu?.() || "";
    if (!name) return {};
    const luck=lunar.getXiuLuck?.() || "";
    const song=lunar.getXiuSong?.() || "";
    return {name,luck,event:[luck ? `${luck}宿`:"",song].filter(Boolean).join("。")};
  } catch { return {}; }
}
export function legacyGong12GodRows(value:unknown): string[] {
  if(!isRecord(value))return [];
  const map = value as BaZiGong12Map;
  const keys:[string,string][]=[
    ["运","大运"],["年","年柱"],["月","月柱"],["日","日柱"],
    ["时","时柱"],["胎","胎元"],["命","命宫"],["身","身宫"],
  ];
  return keys.map(([key,label])=>{
    const item=map[key];
    if (!item) return "";
    return `${label}：${item["干"]?.name || ""}，${item["支"]?.name || ""}`;
  }).filter(Boolean);
}
export function legacyPillarGanzi(v: unknown): string {
  return getPillarGanziText(v);
}
export function legacyNodeGods(node: unknown, opt?: BaZiOpt): string[] {
  if (opt?.showShenSha === false || !isRecord(node)) return [];
  const names = ["goodGods", "neutralGods", "badGods"].flatMap((key) => {
    const val = node[key];
    return Array.isArray(val) ? val : [];
  });
  return filterBaziShenShaByGroups(
    names.filter((x: unknown): x is string => typeof x === "string" && x.length > 0),
    opt?.shenshaGroups,
  );
}
