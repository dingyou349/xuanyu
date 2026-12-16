// ==========================================
// 紫微斗数权威常数与星曜定义 (对齐 PC ZWConst.js & ZiWeiHelper.js)
// ==========================================

export const DI_ZI = ["子", "丑", "寅", "卯", "辰", "巳", "午", "未", "申", "酉", "戌", "亥"];

// 四化天干对应表
export const SI_HUA_MAP: Record<string, [string, string, string, string]> = {
  甲: ["廉贞", "破军", "武曲", "太阳"],
  乙: ["天机", "天梁", "紫微", "太阴"],
  丙: ["天同", "天机", "文昌", "廉贞"],
  丁: ["太阴", "天同", "天机", "巨门"],
  戊: ["贪狼", "太阴", "右弼", "天机"],
  己: ["武曲", "贪狼", "天梁", "文曲"],
  庚: ["太阳", "武曲", "太阴", "天同"],
  辛: ["巨门", "太阳", "文曲", "文昌"],
  壬: ["天梁", "紫微", "左辅", "武曲"],
  癸: ["破军", "巨门", "太阴", "贪狼"],
};

export const SI_HUA_NAMES = ["禄", "权", "科", "忌"] as const;

const HUA_BADGE_TEXT = "var(--ziwei-hua-text, #ffffff)";

export const SI_HUA_COLORS: Record<string, { bg: string; text: string }> = {
  禄: { bg: "var(--ziwei-hua-lu)", text: HUA_BADGE_TEXT },
  权: { bg: "var(--ziwei-hua-quan)", text: HUA_BADGE_TEXT },
  科: { bg: "var(--ziwei-hua-ke)", text: HUA_BADGE_TEXT },
  忌: { bg: "var(--ziwei-hua-ji)", text: HUA_BADGE_TEXT },
};

export const NA_YIN_MAP: Record<string, string> = {
  甲子: "海中金", 乙丑: "海中金", 丙寅: "炉中火", 丁卯: "炉中火", 戊辰: "大林木", 己巳: "大林木", 庚午: "路旁土", 辛未: "路旁土", 壬申: "剑锋金", 癸酉: "剑锋金",
  甲戌: "山头火", 乙亥: "山头火", 丙子: "涧下水", 丁丑: "涧下水", 戊寅: "城头土", 己卯: "城头土", 庚辰: "白蜡金", 辛巳: "白蜡金", 壬午: "杨柳木", 癸未: "杨柳木",
  甲申: "井泉水", 乙酉: "井泉水", 丙戌: "屋上土", 丁亥: "屋上土", 戊子: "霹雳火", 己丑: "霹雳火", 庚寅: "松柏木", 辛卯: "松柏木", 壬辰: "长流水", 癸巳: "长流水",
  甲午: "砂中金", 乙未: "砂中金", 丙申: "山下火", 丁酉: "山下火", 戊戌: "平地木", 己亥: "平地木", 庚子: "壁上土", 辛丑: "壁上土", 壬寅: "金箔金", 癸卯: "金箔金",
  甲辰: "覆灯火", 乙巳: "覆灯火", 丙午: "天河水", 丁未: "天河水", 戊申: "大驿土", 己酉: "大驿土", 庚戌: "钗钏金", 辛亥: "钗钏金", 壬子: "桑柘木", 癸丑: "桑柘木",
  甲寅: "大溪水", 乙卯: "大溪水", 丙辰: "砂中土", 丁巳: "砂中土", 戊午: "天上火", 己未: "天上火", 庚申: "石榴木", 辛酉: "石榴木", 壬戌: "大海水", 癸亥: "大海水",
};

// 4x4 方阵中地支索引 (子=0 .. 亥=11) 在网格行与列的映射 (row: 0..3, col: 0..3)
// 顶行: 巳(5)[0,0], 午(6)[0,1], 未(7)[0,2], 申(8)[0,3]
// 右列: 申(8)[0,3], 酉(9)[1,3], 戌(10)[2,3], 亥(11)[3,3]
// 底行: 寅(2)[3,0], 丑(1)[3,1], 子(0)[3,2], 亥(11)[3,3]
// 左列: 寅(2)[3,0], 卯(3)[2,0], 辰(4)[1,0], 巳(5)[0,0]
export const ZI_GRID_POS: Record<number, { row: number; col: number }> = {
  5: { row: 0, col: 0 }, // 巳
  6: { row: 0, col: 1 }, // 午
  7: { row: 0, col: 2 }, // 未
  8: { row: 0, col: 3 }, // 申
  4: { row: 1, col: 0 }, // 辰
  9: { row: 1, col: 3 }, // 酉
  3: { row: 2, col: 0 }, // 卯
  10: { row: 2, col: 3 }, // 戌
  2: { row: 3, col: 0 }, // 寅
  1: { row: 3, col: 1 }, // 丑
  0: { row: 3, col: 2 }, // 子
  11: { row: 3, col: 3 }, // 亥
};

// 计算指定地支索引对应的网格百分比中心点 (用于 SVG 连线)
export function getPalaceCenterPct(ziIdx: number): { x: number; y: number } {
  const pos = ZI_GRID_POS[ziIdx] || { row: 0, col: 0 };
  return {
    x: (pos.col + 0.5) * 25,
    y: (pos.row + 0.5) * 25,
  };
}

export interface ZiWeiStar {
  name: string;
  starlight?: string;
  sihua?: string;
  type?: "main" | "assist" | "evil" | "small";
}

export interface ZiWeiHouseData {
  name: string;
  ganzi: string;
  direction?: [number, number];
  smallDirection?: number[];
  starsMain?: ZiWeiStar[];
  starsAssist?: ZiWeiStar[];
  starsEvil?: ZiWeiStar[];
  starsSmall?: ZiWeiStar[];
  starsOthersGood?: ZiWeiStar[];
  starsOthersBad?: ZiWeiStar[];
  isLife?: boolean;
  isBody?: boolean;
  phase?: string;
}

export interface ZiWeiPattern {
  name: string;
  category?: string;
  duanyi?: string;
  source_ref?: string;
}

export interface ZiWeiChartData {
  birth?: string;
  yearGan?: string;
  yearZi?: string;
  gender?: string;
  yearPolar?: string;
  wuxingJuText?: string;
  lifeMaster?: string;
  bodyMaster?: string;
  zidou?: string;
  doujun?: string;
  houses: ZiWeiHouseData[];
  nongli?:
    | {
        year?: string;
        yearGanZi?: string;
        month?: string;
        day?: string;
        time?: string;
        birth?: string;
        clockTime?: string;
        leap?: boolean;
        timeAlgApplied?: boolean;
        lateZiAdvancedDay?: boolean;
      }
    | string;
  fourPillars?:
    | {
        year?: string;
        month?: string;
        day?: string;
        time?: string;
      }
    | string;
  fourColumns?: Record<string, { ganzi?: string; ganZhi?: string }> | null;
  patterns?: ZiWeiPattern[];
  /** 传本计算口径回显（本地 TS 引擎产出；后端盘可能缺省）。 */
  timeAlg?: number;
  timeAlgApplied?: boolean;
  timeAlgFallbackReason?: string | null;
  lateZi?: string;
  quanshuHai?: boolean;
  leapMonth?: string;
  yearBoundary?: string;
  tianmaBasis?: string;
  chartType?: number;
  displayMode?: string;
  engineOptions?: Record<string, unknown>;
  /** 命宫 / 身宫在 `houses` 里的下标（右栏「基本信息」显示「命宫/身宫」用；后端盘可能缺省）。 */
  lifeHouseIndex?: number;
  bodyHouseIndex?: number;
}

export interface ZiWeiSquareBoardProps {
  chartData: ZiWeiChartData;
  compactMode?: boolean;
}
