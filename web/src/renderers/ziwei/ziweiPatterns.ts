import GE_PATTERNS from "../../platform/ziwei/tables/ziweige.json";
import starLightJson from "../../platform/ziwei/tables/ziweistarlight.json";
import { SI_HUA_MAP } from "./ziweiConstants";

const HUA_IDX: Record<string, number> = { 禄: 0, 权: 1, 科: 2, 忌: 3 };
const STAR_FIELDS = [
  "starsMain",
  "starsAssist",
  "starsEvil",
  "starsOthersGood",
  "starsOthersBad",
  "starsSmall",
] as const;

export interface ZiWeiPatternCondition {
  op: string;
  star?: string;
  stars?: string[];
  others?: string[];
  branches?: string[];
  gans?: string[];
  target?: string;
  hua?: string;
  huas?: string[];
  levels?: string[];
  atLeast?: number;
  conditions?: ZiWeiPatternCondition[];
}

export interface ZiWeiPatternResult {
  name: string;
  category: "富贵" | "文贵" | "武贵" | "破格" | string;
  duanyi: string;
  source_ref?: string;
  broken: boolean;
  logic?: string;
  conditions?: ZiWeiPatternCondition[];
  breakers?: ZiWeiPatternCondition[];
}

const HUA_NAMES: Record<string, string> = {
  禄: "化禄",
  权: "化权",
  科: "化科",
  忌: "化忌",
};

function joinStars(arr?: string[]): string {
  return (arr || []).join("、");
}

/**
 * 把格局条件原语翻成人话（与星阙端 17 个 op 一一对应）
 */
export function opToText(cond?: ZiWeiPatternCondition): string {
  if (!cond || !cond.op) return "";
  const op = cond.op;
  switch (op) {
    case "and":
      return (cond.conditions || []).map(opToText).filter(Boolean).join("；且 ");
    case "or":
      return (cond.conditions || []).map(opToText).filter(Boolean).join("；或 ");
    case "inMing":
      return `${cond.star}坐命宫`;
    case "inTrine":
      return `${cond.star}会照命宫三方四正`;
    case "inTrineAny":
      return `${joinStars(cond.stars)} 至少 ${cond.atLeast || 1} 颗会命三方`;
    case "same":
      return `${joinStars(cond.stars)}同宫`;
    case "sameAnyOf":
      return `${cond.star}与 ${joinStars(cond.others)} 任一同宫`;
    case "mingZhi":
      return `命宫坐 ${joinStars(cond.branches)} 宫`;
    case "inZhi":
      return `${cond.star}落 ${joinStars(cond.branches)} 宫`;
    case "sandwichMing":
      return `${joinStars(cond.stars)}夹命宫`;
    case "sandwichStarMix":
      return `${cond.star}与生年${HUA_NAMES[cond.hua || ""] || ("化" + (cond.hua || ""))}夹${cond.target}`;
    case "bright":
      return `${cond.star}入庙旺（${joinStars(cond.levels)}）`;
    case "mingNoMainStar":
      return "命宫无正曜（借对宫安星）";
    case "huaMing":
      return `生年${HUA_NAMES[cond.hua || ""] || ("化" + (cond.hua || ""))}星坐命宫`;
    case "huaTrineAll":
      return `生年 ${(cond.huas || []).map((h) => HUA_NAMES[h] || ("化" + h)).join("、")} 皆会命三方`;
    case "huaWithStar":
      return `${cond.star}生年${HUA_NAMES[cond.hua || ""] || ("化" + (cond.hua || ""))}`;
    case "breakBy":
      return `命宫或对宫逢 ${joinStars(cond.stars)}`;
    case "inOpp":
      return `迁移宫（对宫）有 ${joinStars(cond.stars)}`;
    case "sandwichHua":
      return `命宫被生年${HUA_NAMES[cond.hua || ""] || ("化" + (cond.hua || ""))}相夹`;
    case "noneInTrine":
      return `${joinStars(cond.stars)}全不在三方四正`;
    case "notInMing":
      return `${cond.star}不在命宫`;
    case "yearGan":
      return `生年干为 ${joinStars(cond.gans)}`;
    case "female":
      return "女命";
    default:
      return "";
  }
}

interface EvaluationContext {
  chart: any;
  life: number;
  trine: Set<number>;
  idx: (star: string) => number;
  zhiOf: (houseIdx: number) => string | null;
  sandwich: (center: number, a: string, b: string) => boolean;
  huaHouse: (hua: string) => number;
}

function buildCtx(chart: any): EvaluationContext {
  let life = chart.lifeHouseIndex;
  if (life == null || life < 0) {
    const found = (chart.houses || []).findIndex(
      (h: any) => h && (h.isLife || String(h.name || "").includes("命"))
    );
    life = found >= 0 ? found : 0;
  }
  const yearGan =
    chart.yearGan ||
    (chart.nongli?.yearGanZi ? chart.nongli.yearGanZi.charAt(0) : "甲");

  const starIdx: Record<string, number> = {};
  const houses = chart.houses || [];
  for (let i = 0; i < 12; i++) {
    const h = houses[i] || {};
    STAR_FIELDS.forEach((f) => {
      const arr = h[f] || [];
      arr.forEach((s: any) => {
        const rawName = typeof s === "string" ? s : s?.name || "";
        const nm = rawName.charAt(0) === "副" ? rawName.slice(1) : rawName;
        if (nm) {
          starIdx[nm] = i;
        }
      });
    });
  }

  const trine = new Set<number>([
    life,
    (life - 4 + 12) % 12,
    (life + 4) % 12,
    (life + 6) % 12,
  ]);
  const idx = (star: string) => (starIdx[star] == null ? -1 : starIdx[star]);
  const zhiOf = (houseIdx: number) => {
    const gz = houses[houseIdx]?.ganzi;
    return gz ? gz.charAt(1) : null;
  };
  const sandwich = (center: number, a: string, b: string) => {
    const left = (center + 11) % 12;
    const right = (center + 1) % 12;
    const ia = idx(a);
    const ib = idx(b);
    return (ia === left && ib === right) || (ia === right && ib === left);
  };
  const hua4 = SI_HUA_MAP[yearGan] || SI_HUA_MAP["甲"] || [];
  const huaHouse = (hua: string) => {
    const hi = HUA_IDX[hua];
    if (hi == null || !hua4[hi]) return -1;
    return idx(hua4[hi]);
  };

  return { chart, life, trine, idx, zhiOf, sandwich, huaHouse };
}

function evalCond(cond: any, ctx: EvaluationContext): boolean {
  if (!cond) return false;
  const op = String(cond.op);
  const list = (k: string) =>
    Array.isArray(cond[k]) ? cond[k].map(String) : [];

  switch (op) {
    case "and":
      return (cond.conditions || []).every((c: any) => evalCond(c, ctx));
    case "or":
      return (cond.conditions || []).some((c: any) => evalCond(c, ctx));
    case "inMing":
      return ctx.idx(String(cond.star)) === ctx.life;
    case "inTrine":
      return ctx.trine.has(ctx.idx(String(cond.star)));
    case "inTrineAny": {
      const need = cond.atLeast != null ? Number(cond.atLeast) : 1;
      let n = 0;
      list("stars").forEach((s) => {
        if (ctx.trine.has(ctx.idx(s))) {
          n++;
        }
      });
      return n >= need;
    }
    case "same": {
      let first = -2;
      const stars = list("stars");
      for (let i = 0; i < stars.length; i++) {
        const v = ctx.idx(stars[i]);
        if (v < 0) return false;
        if (first === -2) first = v;
        else if (v !== first) return false;
      }
      return first >= 0;
    }
    case "sameAnyOf": {
      const base = ctx.idx(String(cond.star));
      if (base < 0) return false;
      return list("others").some((s) => ctx.idx(s) === base);
    }
    case "mingZhi": {
      const mz = ctx.zhiOf(ctx.life);
      return mz ? list("branches").indexOf(mz) >= 0 : false;
    }
    case "inZhi": {
      const i = ctx.idx(String(cond.star));
      const z = i >= 0 ? ctx.zhiOf(i) : null;
      return z ? list("branches").indexOf(z) >= 0 : false;
    }
    case "sandwichMing": {
      const ss = list("stars");
      return ss.length === 2 && ctx.sandwich(ctx.life, ss[0], ss[1]);
    }
    case "sandwichStarMix": {
      const t = ctx.idx(String(cond.target));
      if (t < 0) return false;
      const left = (t + 11) % 12;
      const right = (t + 1) % 12;
      const si = ctx.idx(String(cond.star));
      const hi = ctx.huaHouse(String(cond.hua));
      return (si === left && hi === right) || (si === right && hi === left);
    }
    case "bright": {
      const i = ctx.idx(String(cond.star));
      if (i < 0) return false;
      const z = ctx.zhiOf(i);
      const starName = String(cond.star);
      const starTable = (starLightJson as unknown as Record<string, Record<string, string | null>>)[starName];
      const lt = z && starTable ? starTable[z] : null;
      return lt != null && list("levels").indexOf(lt) >= 0;
    }
    case "mingNoMainStar":
      return (ctx.chart.houses[ctx.life]?.starsMain || []).length === 0;
    case "huaMing":
      return ctx.huaHouse(String(cond.hua)) === ctx.life;
    case "huaTrineAll":
      return list("huas").every((h) => ctx.trine.has(ctx.huaHouse(h)));
    case "huaWithStar": {
      const i = ctx.idx(String(cond.star));
      return i >= 0 && i === ctx.huaHouse(String(cond.hua));
    }
    case "breakBy": {
      const qian = (ctx.life + 6) % 12;
      return list("stars").some((s) => {
        const i = ctx.idx(s);
        return i === ctx.life || i === qian;
      });
    }
    case "inOpp": {
      const opp = (ctx.life + 6) % 12;
      return list("stars").some((s) => ctx.idx(s) === opp);
    }
    case "sandwichHua": {
      const l = (ctx.life + 11) % 12;
      const r = (ctx.life + 1) % 12;
      const hi = ctx.huaHouse(String(cond.hua));
      return hi === l || hi === r;
    }
    case "noneInTrine":
      return !list("stars").some((s) => ctx.trine.has(ctx.idx(s)));
    case "notInMing":
      return ctx.idx(String(cond.star)) !== ctx.life;
    case "yearGan":
      return list("gans").includes(String(ctx.chart.yearGan));
    case "female": {
      const gender = ctx.chart.gender;
      return gender != null ? gender === "Female" || gender === 0 || gender === "0" : ctx.chart.male === false;
    }
    default:
      return false;
  }
}

/**
 * 自动识别紫微格局（完全对齐星阙端 1:1 规则）
 */
export function detectPatterns(chart: any): ZiWeiPatternResult[] {
  const res: ZiWeiPatternResult[] = [];
  if (!chart || !chart.houses || chart.houses.length < 12) {
    return res;
  }
  const ctx = buildCtx(chart);
  const patternsTable = GE_PATTERNS as Record<string, any>;

  Object.keys(patternsTable).forEach((name) => {
    const rule = patternsTable[name];
    if (!rule) return;
    const conds = rule.conditions || [];
    const logic = rule.logic || "AND";
    const hit =
      String(logic).toUpperCase() === "OR"
        ? conds.some((c: any) => evalCond(c, ctx))
        : conds.every((c: any) => evalCond(c, ctx));
    if (!hit) return;

    let broken = false;
    if (Array.isArray(rule.breakers)) {
      broken = rule.breakers.some((b: any) => evalCond(b, ctx));
    }
    res.push({
      name,
      category: rule.category || "富贵",
      duanyi: rule.duanyi || "",
      source_ref: rule.source_ref || "",
      broken,
      logic,
      conditions: rule.conditions,
      breakers: rule.breakers,
    });
  });

  return res;
}
