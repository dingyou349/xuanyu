import type { WuxingScore, WuxingStrengthResult } from "../baziWuxing";
import type { ChengBaiResult, GejuItem, GejuYongShenResult, YongShenSchool } from "../baziGejuYongShen";
import { getRelation, ZHI_CANG_GAN } from "../BaZiLuckFlowPanel";
import {
  GEJU_PLAIN_SUMMARY,
  extractElementsFromTokens,
  resolveDayMasterProfile,
  resolveTenGodSimple,
  type DayMasterProfile,
} from "../baziBeginnerInsights";

type TenGodSimple = NonNullable<ReturnType<typeof resolveTenGodSimple>>;
import {
  getBranchCell,
  getStemCell,
  isRecord,
  type BaZiFourColumns,
  type BaZiLuckListItem,
  type BaZiPillarNode,
  type BaZiYearFlowItem,
} from "../baziTypes";

export const TOKEN_COLOR_MAP: Record<string, string> = {
  木: "var(--horosa-bazi-wood)",
  火: "var(--horosa-bazi-fire)",
  土: "var(--horosa-bazi-earth)",
  金: "var(--horosa-bazi-metal)",
  水: "var(--horosa-bazi-water)",
};

const BRANCH_MAIN_STEM: Record<string, string> = {
  子: "癸", 丑: "己", 寅: "甲", 卯: "乙", 辰: "戊", 巳: "丙",
  午: "丁", 未: "己", 申: "庚", 酉: "辛", 戌: "戊", 亥: "壬",
};

const ZHI_CLASH_MAP: Record<string, string> = {
  子: "午", 午: "子", 丑: "未", 未: "丑", 寅: "申", 申: "寅",
  卯: "酉", 酉: "卯", 辰: "戌", 戌: "辰", 巳: "亥", 亥: "巳",
};

const ZHI_HE_MAP: Record<string, string> = {
  子: "丑", 丑: "子", 寅: "亥", 亥: "寅", 卯: "戌", 戌: "卯",
  辰: "酉", 酉: "辰", 巳: "申", 申: "巳", 午: "未", 未: "午",
};

const SCHOOL_LABEL: Record<string, string> = {
  fuyi: "扶抑派",
  geju: "格局派",
  tiaohou: "调候派",
  bingyao: "病药派",
  tongguan: "通关派",
};

export interface BaZiPlainTopicContext {
  dayMasterText: string;
  verdict: string;
  xiText: string;
  jiText: string;
  luckText: string;
  yearText: string;
  pillarsText: string;
}

export interface BaZiPlainViewModel {
  dayStem: string;
  dayBranch: string;
  dayProfile: DayMasterProfile | null;
  dm: WuxingStrengthResult["dayMaster"];
  wuxingStat: WuxingStrengthResult | null;
  verdict: string;
  samePct: number;
  otherPct: number;
  primarySchool?: YongShenSchool;
  xiElements: string[];
  jiElements: string[];
  xiText: string;
  jiText: string;
  scores: WuxingScore[];
  strongestEl: WuxingScore | null;
  weakEls: WuxingScore[];
  ge: GejuItem | null | undefined;
  cb: ChengBaiResult | null | undefined;
  gejuPlain: string;
  luckGanzi: string;
  luckSub?: string;
  luckStem: string;
  luckBranch: string;
  luckStemGod: TenGodSimple | null;
  luckBranchGod: TenGodSimple | null;
  yearNum?: number;
  yearGanzi: string;
  yearStemGod: TenGodSimple | null;
  yearBranchGod: TenGodSimple | null;
  yearTriggers: Array<{ kind: "he" | "clash" | "same"; text: string }>;
  dayBranchMainGod: TenGodSimple | null;
  dayHiddenStems: string[];
  topicCtx: BaZiPlainTopicContext;
}

export type BaZiPlainLuckInput = BaZiLuckListItem | BaZiPillarNode | Record<string, unknown> | null | undefined;
export type BaZiPlainYearInput = BaZiYearFlowItem | BaZiPillarNode | Record<string, unknown> | null | undefined;

function readPillarStem(node: unknown): string {
  if (!isRecord(node)) return "";
  if (typeof node.stem === "string") return node.stem;
  if (isRecord(node.stem) && typeof node.stem.cell === "string") return node.stem.cell;
  return "";
}

function readPillarBranch(node: unknown): string {
  if (!isRecord(node)) return "";
  if (typeof node.branch === "string") return node.branch;
  if (isRecord(node.branch) && typeof node.branch.cell === "string") return node.branch.cell;
  return "";
}

export function deriveBaZiPlainModel({
  four,
  wuxingStat,
  gejuYongShen,
  activeLuck,
  activeYear,
  school,
}: {
  four: BaZiFourColumns;
  wuxingStat: WuxingStrengthResult | null;
  gejuYongShen: GejuYongShenResult | null;
  activeLuck?: BaZiPlainLuckInput;
  activeYear?: BaZiPlainYearInput;
  school: string;
}): BaZiPlainViewModel {
  const dayStem = getStemCell(four.day);
  const dayBranch = getBranchCell(four.day);
  const dayProfile = resolveDayMasterProfile(dayStem);

  const dm = wuxingStat?.dayMaster ?? null;
  const verdict = dm?.verdict || "中和";
  const samePct = typeof dm?.samePercent === "number" ? dm.samePercent : 50;
  const otherPct = Math.max(0, Math.round((100 - samePct) * 10) / 10);

  const schools: YongShenSchool[] = Array.isArray(gejuYongShen?.schools) ? gejuYongShen.schools : [];
  const primarySchool =
    schools.find((s) => SCHOOL_LABEL[school] && s.school === SCHOOL_LABEL[school]) ||
    schools.find((s) => s.school === "扶抑派") ||
    schools[0];

  const xiElements = extractElementsFromTokens(primarySchool?.xi || []);
  const jiElements = extractElementsFromTokens(primarySchool?.ji || []);
  const xiText = primarySchool?.xi?.length ? primarySchool.xi.join("、") : "均衡平和";
  const jiText = primarySchool?.ji?.length ? primarySchool.ji.join("、") : "无明显偏忌";

  const scores: WuxingScore[] = Array.isArray(wuxingStat?.scores) ? wuxingStat.scores : [];
  const strongestEl = scores.length
    ? scores.reduce((best, cur) => (cur.percent > best.percent ? cur : best), scores[0])
    : null;
  const weakEls = scores.filter((s) => s.percent < 12);

  const ge = gejuYongShen?.geju;
  const cb = gejuYongShen?.chengBai;
  const gejuPlain =
    (ge?.name && GEJU_PLAIN_SUMMARY[ge.name]) ||
    (ge?.name ? `以月令「${ge.name}」为命局主气框架，决定人生发力方式与核心舞台。` : "");

  const luckRec = isRecord(activeLuck) ? activeLuck : undefined;
  const luckSub = typeof luckRec?.sub === "string" ? luckRec.sub : undefined;
  const luckGanzi =
    luckRec?.type === "small"
      ? "童限小运"
      : (typeof luckRec?.ganzi === "string" ? luckRec.ganzi : "") ||
        (readPillarStem(luckRec) + readPillarBranch(luckRec)) ||
        "";
  const luckStem =
    readPillarStem(luckRec) || (luckGanzi && luckGanzi !== "童限小运" ? luckGanzi.charAt(0) : "");
  const luckBranch =
    readPillarBranch(luckRec) || (luckGanzi && luckGanzi !== "童限小运" ? luckGanzi.charAt(1) : "");
  const luckStemGod = resolveTenGodSimple(luckStem ? getRelation(dayStem, luckStem) : "");
  const luckBranchGod = resolveTenGodSimple(
    luckBranch && BRANCH_MAIN_STEM[luckBranch] ? getRelation(dayStem, BRANCH_MAIN_STEM[luckBranch]) : "",
  );

  const yearRec = isRecord(activeYear) ? activeYear : undefined;
  const yearNum = typeof yearRec?.year === "number" ? yearRec.year : undefined;
  const liunianRec = isRecord(yearRec?.liunianPillar) ? yearRec.liunianPillar : undefined;
  const yearGanzi =
    (typeof liunianRec?.ganzi === "string" ? liunianRec.ganzi : "") ||
    (typeof yearRec?.ganzi === "string" ? yearRec.ganzi : "") ||
    (readPillarStem(yearRec) + readPillarBranch(yearRec)) ||
    "";
  const yearStem = yearGanzi ? yearGanzi.charAt(0) : "";
  const yearBranch = yearGanzi ? yearGanzi.charAt(1) : "";
  const yearStemGod = resolveTenGodSimple(yearStem ? getRelation(dayStem, yearStem) : "");
  const yearBranchGod = resolveTenGodSimple(
    yearBranch && BRANCH_MAIN_STEM[yearBranch] ? getRelation(dayStem, BRANCH_MAIN_STEM[yearBranch]) : "",
  );

  const natalBranches = [
    { name: "年支（祖荫/早年）", branch: getBranchCell(four.year) },
    { name: "月支（事业/父母）", branch: getBranchCell(four.month) },
    { name: "日支（夫妻/内在）", branch: dayBranch },
    { name: "时支（子女/成果）", branch: getBranchCell(four.time) },
  ].filter((b) => Boolean(b.branch));

  const yearTriggers: Array<{ kind: "he" | "clash" | "same"; text: string }> = [];
  if (yearBranch) {
    for (const nb of natalBranches) {
      if (ZHI_CLASH_MAP[yearBranch] === nb.branch) {
        yearTriggers.push({
          kind: "clash",
          text: `流年地支「${yearBranch}」与${nb.name}「${nb.branch}」相冲 —— 该领域易有变动、迁徙或破局转机`,
        });
      } else if (ZHI_HE_MAP[yearBranch] === nb.branch) {
        yearTriggers.push({
          kind: "he",
          text: `流年地支「${yearBranch}」与${nb.name}「${nb.branch}」六合 —— 该领域易得合作、结缘或资源整合`,
        });
      } else if (yearBranch === nb.branch) {
        yearTriggers.push({
          kind: "same",
          text: `流年地支「${yearBranch}」伏吟${nb.name} —— 强化原局主题，适合复盘深耕`,
        });
      }
    }
  }

  const pillarsText = [
    four.year?.ganzi || `${getStemCell(four.year)}${getBranchCell(four.year)}`,
    four.month?.ganzi || `${getStemCell(four.month)}${getBranchCell(four.month)}`,
    four.day?.ganzi || `${dayStem}${dayBranch}`,
    four.time?.ganzi || `${getStemCell(four.time)}${getBranchCell(four.time)}`,
  ]
    .filter(Boolean)
    .join(" ");

  const dayBranchMainGod = resolveTenGodSimple(
    dayBranch && BRANCH_MAIN_STEM[dayBranch] ? getRelation(dayStem, BRANCH_MAIN_STEM[dayBranch]) : "",
  );
  const dayHiddenStems = (dayBranch && ZHI_CANG_GAN[dayBranch]) || [];

  const topicCtx: BaZiPlainTopicContext = {
    dayMasterText: dayProfile ? `${dayProfile.stem}${dayProfile.element}日主（${dayProfile.imagery}）` : `${dayStem}日主`,
    verdict,
    xiText,
    jiText,
    luckText: luckGanzi ? `${luckGanzi}${luckGanzi === "童限小运" ? "" : "大运"}` : "当前大运",
    yearText: yearNum ? `${yearNum}年${yearGanzi}` : yearGanzi || "当前流年",
    pillarsText,
  };

  return {
    dayStem,
    dayBranch,
    dayProfile,
    dm,
    wuxingStat,
    verdict,
    samePct,
    otherPct,
    primarySchool,
    xiElements,
    jiElements,
    xiText,
    jiText,
    scores,
    strongestEl,
    weakEls,
    ge,
    cb,
    gejuPlain,
    luckGanzi,
    luckSub,
    luckStem,
    luckBranch,
    luckStemGod,
    luckBranchGod,
    yearNum,
    yearGanzi,
    yearStemGod,
    yearBranchGod,
    yearTriggers,
    dayBranchMainGod,
    dayHiddenStems,
    topicCtx,
  };
}
