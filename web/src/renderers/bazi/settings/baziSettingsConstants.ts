// ==========================================
// 八字星阙端设置常量与口径定义 (对齐 PC CnTraditionInput.js)
// ==========================================

import { readJsonStorage, writeJsonStorage } from "../../shared/rendererStorage";
import type { GejuYongShenResult, YongShenSchool } from "../baziGejuYongShen";

export interface BaZiOpt {
  // 起盘选项
  gender?: number; // 1: 男, 0: 女, -1: 未知(按男排)
  timeAlg?: number; // 0: 真太阳时, 3: 平太阳时, 1: 直接时间, 2: 春分定卯时
  phaseType?: number; // 0: 长生火土同（阴阳同序）, 1: 长生水土同（阴阳同序）, 2: 长生阳顺阴逆
  tianyiSchool?: "xieji" | "ziping";
  godKeyPos?: "年" | "日" | "年日"; // 按年柱查 / 按日柱查 / 年日都查
  ziHourMode?: "zichu" | "zichuToday" | "yezi" | "zizheng"; // 晚子时四态
  minggongMethod?: "tongxing" | "shufa" | "fengyou"; // 通行版 / 子平数法 / 星命式（逢酉安身）
  fenyeVersion?: "common" | "fajue"; // 通行版 / 法诀版
  southMonth?: "none" | "chong"; // 不对冲 / 对冲
  jieqiFrame?: "apparent" | "absolute"; // 交节比较：按真太阳时 / 按绝对时刻
  adjustJieqi?: 0 | 1; // 节气按纬度调整：0 不调 / 1 按纬度调整
  luRenGe?: "luren" | "benqi"; // 禄刃定格：按禄刃位 / 按月令本气比劫
  guaScheme?: "najia" | "fangwei"; // 卦释配卦：天干按纳甲 / 天干按方位
  dayunPrecision?: "precise" | "integer"; // 精确(年月日时) / 取整岁
  cangVersion?: "common" | "fenye"; // 通行版 / 分野加权
  zodiacBoundary?: "lichun" | "lunar"; // 立春 / 正月初一

  // 断命流派
  school?:
    | "zonghe"
    | "fuyi"
    | "geju"
    | "tiaohou"
    | "bingyao"
    | "tongguan"
    | "mangpai"
    | "nayin";

  // 显示设置
  showRelations?: boolean; // 刑冲破害
  showShenSha?: boolean; // 神煞
  showSchoolMarks?: boolean; // 流派标记
  showXiaoyun?: boolean; // 小运
  ageStyle?: "nominal" | "real"; // 虚岁 / 周岁
  uiMode?: "modern" | "legacy"; // 新星阙UI / 旧星阙UI
  onlyZiGanShen?: boolean; // 只显示地支藏干十神
  shenshaGroups?: {
    ji?: boolean; // 吉神
    xiong?: boolean; // 凶煞
    yue?: boolean; // 月令系
    ri?: boolean; // 日柱系
  };
}

export const BAZI_SCHOOL_ITEMS: ReadonlyArray<[NonNullable<BaZiOpt["school"]>, string]> = [
  ["zonghe", "综合总论"],
  ["fuyi", "扶抑定用"],
  ["geju", "月令格局"],
  ["tiaohou", "寒暖调候"],
  ["bingyao", "病药取用"],
  ["tongguan", "通关取用"],
  ["mangpai", "盲派做功"],
  ["nayin", "纳音古法"],
];

const SCHOOL_MATCH_ALIASES: Record<string, string[]> = {
  fuyi: ["扶抑派", "扶抑定用"],
  geju: ["格局派", "月令格局"],
  tiaohou: ["调候派", "寒暖调候"],
  bingyao: ["病药派", "病药取用"],
  tongguan: ["通关派", "通关取用"],
};

export function findBaZiSchoolDecision(
  gejuYongShen: Pick<GejuYongShenResult, "schools" | "tongguan"> | null | undefined,
  school?: string,
): YongShenSchool | null {
  if (!gejuYongShen || !school) return null;
  const aliases = SCHOOL_MATCH_ALIASES[school];
  if (!aliases) return null;
  const fromSchools = Array.isArray(gejuYongShen.schools)
    ? gejuYongShen.schools.find((row) => aliases.includes(row?.school))
    : null;
  return fromSchools || (school === "tongguan" ? gejuYongShen.tongguan || null : null);
}

export const DEFAULT_BAZI_OPT: BaZiOpt = {
  gender: 1,
  timeAlg: 0,
  phaseType: 0,
  godKeyPos: "年",
  tianyiSchool: "xieji",
  ziHourMode: "zichu",
  minggongMethod: "tongxing",
  fenyeVersion: "common",
  southMonth: "none",
  jieqiFrame: "apparent",
  adjustJieqi: 0,
  luRenGe: "luren",
  guaScheme: "najia",
  dayunPrecision: "precise",
  cangVersion: "common",
  zodiacBoundary: "lichun",
  school: "zonghe",
  showRelations: true,
  showShenSha: true,
  showSchoolMarks: false,
  showXiaoyun: true,
  ageStyle: "nominal",
  uiMode: "modern",
  onlyZiGanShen: true,
  shenshaGroups: {
    ji: true,
    xiong: true,
    yue: true,
    ri: true,
  },
};

const BAZI_OPT_STORAGE_KEY = "baziopt";

export function loadSavedBaZiOpt(): BaZiOpt {
  const parsed = readJsonStorage<Partial<BaZiOpt> | null>(BAZI_OPT_STORAGE_KEY, null);
  if (!parsed) return DEFAULT_BAZI_OPT;
  return {
    ...DEFAULT_BAZI_OPT,
    ...parsed,
    shenshaGroups: { ...DEFAULT_BAZI_OPT.shenshaGroups, ...(parsed.shenshaGroups || {}) },
  };
}

export function saveBaZiOpt(opt: BaZiOpt): void {
  writeJsonStorage(BAZI_OPT_STORAGE_KEY, opt);
}
