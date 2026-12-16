import {
  getBranchNode,
  getStemNode,
  type BaZiFourColumns,
  type BaZiStemBranchNode,
} from "./baziTypes";

// 五行力量统计（对齐 PC 端 utils/baziWuxing.js 权威算法）
// 学理见八字大全 §9.1.1「量化打分法」

const EL_KEYS = ["Wood", "Fire", "Earth", "Metal", "Water"] as const;
type ElementKey = (typeof EL_KEYS)[number];

export const EL_LABEL: Record<string, string> = {
  Wood: "木",
  Fire: "火",
  Earth: "土",
  Metal: "金",
  Water: "水",
  wood: "木",
  fire: "火",
  earth: "土",
  metal: "金",
  water: "水",
};

// 生我（印枭）：火←木、土←火、金←土、水←金、木←水
export const GEN_BY: Record<string, string> = {
  Wood: "Water",
  Fire: "Wood",
  Earth: "Fire",
  Metal: "Earth",
  Water: "Metal",
};

export const DEFAULT_WEIGHTS = {
  tianGan: 100, // 透出天干各 +100
  cangBenQi: 100, // 地支本气藏干 +100
  cangZhongQi: 60, // 地支中气藏干 +60
  cangYuQi: 30, // 地支余气藏干 +30
  monthMult: 1.5, // 月令（得令）地支藏干 ×1.5
};

const PILLARS = ["year", "month", "day", "time"] as const;

// 月支 → 季(三会)
const BRANCH_SEASON: Record<string, string> = {
  寅: "spring",
  卯: "spring",
  辰: "spring",
  巳: "summer",
  午: "summer",
  未: "summer",
  申: "autumn",
  酉: "autumn",
  戌: "autumn",
  亥: "winter",
  子: "winter",
  丑: "winter",
};

// 季 → 各五行 旺/相/休/囚/死
const SEASON_STATE: Record<string, Record<string, string>> = {
  spring: { Wood: "旺", Fire: "相", Water: "休", Metal: "囚", Earth: "死" },
  summer: { Fire: "旺", Earth: "相", Wood: "休", Water: "囚", Metal: "死" },
  autumn: { Metal: "旺", Water: "相", Earth: "休", Fire: "囚", Wood: "死" },
  winter: { Water: "旺", Wood: "相", Metal: "休", Earth: "囚", Fire: "死" },
  siji: { Earth: "旺", Metal: "相", Fire: "休", Wood: "囚", Water: "死" },
};

const STATE_SCORE: Record<string, number> = {
  旺: 40,
  相: 30,
  休: -10,
  囚: -20,
  死: -30,
};

// 十干禄(临官)支与阳刃(阳干帝旺)支
const LU_ZHI: Record<string, string> = {
  甲: "寅",
  乙: "卯",
  丙: "巳",
  丁: "午",
  戊: "巳",
  己: "午",
  庚: "申",
  辛: "酉",
  壬: "亥",
  癸: "子",
};

const REN_ZHI: Record<string, string> = {
  甲: "卯",
  丙: "午",
  戊: "午",
  庚: "酉",
  壬: "子",
};

const CHANG_SHENG_ZHI: Record<string, string> = {
  甲: "亥",
  乙: "午",
  丙: "寅",
  丁: "酉",
  戊: "寅",
  己: "酉",
  庚: "巳",
  辛: "子",
  壬: "申",
  癸: "卯",
};

const KU_ZHI = new Set(["辰", "戌", "丑", "未"]);

const ROOT_SCORE: Record<string, number> = {
  禄刃: 30,
  本气库: 25,
  本气: 20,
  长生: 15,
  中气: 10,
  余气: 6,
};

const PILLAR_CN: Record<string, string> = {
  year: "年支",
  month: "月支",
  day: "日支",
  time: "时支",
};

export interface WuxingScore {
  key: string;
  label: string;
  score: number;
  percent: number;
}

export interface DayMasterStat {
  element: string;
  same: number;
  other: number;
  samePercent: number;
  verdict: "身强" | "身弱" | "中和";
}

export interface RootItem {
  pillar: string;
  branch: string;
  type: string;
  score: number;
}

export interface DimensionsStat {
  deLing: { state: string; score: number; got: boolean } | null;
  deDi: { roots: RootItem[]; score: number };
  deShi: {
    count: number;
    stems: { pillar: string; gan: string; rel: string }[];
    score: number;
  };
  summary: string;
}

export interface WuxingStrengthResult {
  scores: WuxingScore[];
  total: number;
  dominant: string;
  weakest: string;
  dayMaster: DayMasterStat | null;
  dimensions: DimensionsStat | null;
  weights: typeof DEFAULT_WEIGHTS;
  cangVersion: string;
  method: string;
}

export interface WuxingStrengthOptions {
  weights?: Partial<typeof DEFAULT_WEIGHTS>;
  strongCut?: number;
  weakCut?: number;
}

function computeDimensions(
  four: BaZiFourColumns,
  dayEl: string,
  dayGan: string,
): DimensionsStat | null {
  if (!dayEl || !dayGan) return null;
  const monZhi = getBranchNode(four.month)?.cell || "";
  let deLing = null;
  if (monZhi && BRANCH_SEASON[monZhi]) {
    const season = (dayEl === "Earth" && KU_ZHI.has(monZhi)) ? "siji" : BRANCH_SEASON[monZhi];
    const state = SEASON_STATE[season]?.[dayEl] || "休";
    deLing = { state, score: STATE_SCORE[state] || 0, got: state === "旺" || state === "相" };
  }

  const roots: RootItem[] = [];
  let deDiScore = 0;
  PILLARS.forEach((pk) => {
    const p = four[pk];
    const zhi = getBranchNode(p)?.cell || "";
    const cang = p?.stemInBranch || [];
    const idx = cang.findIndex((c: BaZiStemBranchNode) => c && c.element === dayEl);
    if (idx < 0 || !zhi) return;

    let type: string;
    if (LU_ZHI[dayGan] === zhi || REN_ZHI[dayGan] === zhi) {
      type = "禄刃";
    } else if (idx === 0) {
      type = KU_ZHI.has(zhi) ? "本气库" : "本气";
    } else if (CHANG_SHENG_ZHI[dayGan] === zhi) {
      type = "长生";
    } else {
      type = idx === 1 ? "中气" : "余气";
    }

    const base = ROOT_SCORE[type] || 6;
    const score = pk === "month" ? base * 2 : base;
    deDiScore += score;
    roots.push({ pillar: PILLAR_CN[pk], branch: zhi, type, score });
  });

  const helpers: { pillar: string; gan: string; rel: string }[] = [];
  (["year", "month", "time"] as const).forEach((pk) => {
    const st = getStemNode(four[pk]);
    const rel = st?.relative || "";
    if (st?.cell && (rel === "印" || rel === "枭" || rel === "比" || rel === "劫")) {
      helpers.push({ pillar: PILLAR_CN[pk].replace("支", "干"), gan: st.cell, rel });
    }
  });

  const deShi = { count: helpers.length, stems: helpers, score: helpers.length * 20 };
  const parts: string[] = [];
  if (deLing) {
    parts.push(deLing.got ? `得令(${deLing.state})` : `失令(${deLing.state})`);
  }
  parts.push(roots.length ? `得地(${roots.length}根)` : "不得地");
  parts.push(deShi.count ? `得势(${deShi.count}透)` : "不得势");

  return {
    deLing,
    deDi: { roots, score: Math.round(deDiScore) },
    deShi,
    summary: parts.join("·"),
  };
}

export function computeWuxingStrength(
  four: BaZiFourColumns | null | undefined,
  options?: WuxingStrengthOptions,
): WuxingStrengthResult | null {
  if (!four) return null;
  const opt = options || {};
  const w = Object.assign({}, DEFAULT_WEIGHTS, opt.weights || {});
  const cangW = [w.cangBenQi, w.cangZhongQi, w.cangYuQi];
  const raw: Record<string, number> = { Wood: 0, Fire: 0, Earth: 0, Metal: 0, Water: 0 };

  PILLARS.forEach((pk) => {
    const p = four[pk];
    if (!p) return;
    const stemEl = getStemNode(p)?.element;
    if (stemEl && raw[stemEl] !== undefined) {
      raw[stemEl] += w.tianGan;
    }
    const isMonth = pk === "month";
    const cang = p.stemInBranch || [];
    cang.forEach((s: BaZiStemBranchNode, idx: number) => {
      const e = s?.element;
      if (!(e && raw[e] !== undefined)) return;
      const base = cangW[idx] !== undefined ? cangW[idx] : w.cangYuQi;
      const mult = isMonth ? w.monthMult : 1;
      raw[e] += base * mult;
    });
  });

  const total = EL_KEYS.reduce((a, e) => a + raw[e], 0) || 1;
  const r1 = (n: number) => Math.round(n * 10) / 10;
  const scores: WuxingScore[] = EL_KEYS.map((e) => ({
    key: e,
    label: EL_LABEL[e],
    score: r1(raw[e]),
    percent: r1((raw[e] / total) * 100),
  }));
  const sorted = scores.toSorted((a, b) => b.score - a.score);

  const dayStem = getStemNode(four.day);
  const dayEl = dayStem?.element || "";
  let dayMaster: DayMasterStat | null = null;
  if (dayEl && raw[dayEl] !== undefined) {
    const yin = GEN_BY[dayEl];
    const same = (raw[yin] || 0) + (raw[dayEl] || 0);
    const other = total - same;
    const ratio = same / total;
    const strongCut = opt.strongCut !== undefined ? opt.strongCut : 0.55;
    const weakCut = opt.weakCut !== undefined ? opt.weakCut : 0.45;
    let verdict: "身强" | "身弱" | "中和" = "中和";
    if (ratio > strongCut) verdict = "身强";
    else if (ratio < weakCut) verdict = "身弱";

    dayMaster = {
      element: EL_LABEL[dayEl] || dayEl,
      same: r1(same),
      other: r1(other),
      samePercent: r1(ratio * 100),
      verdict,
    };
  }

  return {
    scores,
    total: r1(total),
    dominant: sorted[0]?.label || "",
    weakest: sorted[sorted.length - 1]?.label || "",
    dayMaster,
    dimensions: computeDimensions(four, dayEl, dayStem?.cell || ""),
    weights: w,
    cangVersion: "common",
    method: "通行示例",
  };
}

