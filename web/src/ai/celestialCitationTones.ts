import type { CitationRule } from "./celestialCitationRules";

/**
 * 典藏彩墨语义色板令牌：
 * 所有具体颜色均由 `wuxing-tokens.css` 与 `tokens.css` 的语义变量驱动，
 * 在 宣纸 / 素白 / 松墨 三套主题下均保持高对比度（>= 4.5:1）与矿石彩墨和谐度。
 */
export type CelestialEntityTone =
  | "wood"
  | "fire"
  | "earth"
  | "metal"
  | "water"
  | "lu"
  | "quan"
  | "ke"
  | "ji"
  | "astro-air"
  | "accent";

export interface CelestialToneMeta {
  tone: CelestialEntityTone;
  category: string;
}

const STEM_TONE: Record<string, CelestialEntityTone> = {
  甲: "wood",
  乙: "wood",
  丙: "fire",
  丁: "fire",
  戊: "earth",
  己: "earth",
  庚: "metal",
  辛: "metal",
  壬: "water",
  癸: "water",
};

const BRANCH_TONE: Record<string, CelestialEntityTone> = {
  寅: "wood",
  卯: "wood",
  巳: "fire",
  午: "fire",
  辰: "earth",
  戌: "earth",
  丑: "earth",
  未: "earth",
  申: "metal",
  酉: "metal",
  亥: "water",
  子: "water",
};

const ZIWEI_STAR_TONE: Record<string, CelestialEntityTone> = {
  紫微: "earth",
  天府: "earth",
  天梁: "earth",
  天机: "wood",
  贪狼: "wood",
  太阳: "fire",
  廉贞: "fire",
  火星: "fire",
  铃星: "fire",
  武曲: "metal",
  七杀: "metal",
  擎羊: "metal",
  陀罗: "metal",
  天同: "water",
  太阴: "water",
  巨门: "water",
  天相: "water",
  破军: "water",
  文曲: "water",
  文昌: "metal",
  左辅: "earth",
  右弼: "water",
  禄存: "earth",
  天马: "fire",
  地空: "fire",
  地劫: "fire",
};

const TONE_LABEL: Record<CelestialEntityTone, string> = {
  wood: "五行·木",
  fire: "五行·火",
  earth: "五行·土",
  metal: "五行·金",
  water: "五行·水",
  lu: "吉化·禄",
  quan: "旺势·权",
  ke: "文名·科",
  ji: "留意·忌",
  "astro-air": "星象·风",
  accent: "实盘术数",
};

const ASTRO_PLANET_TONE: Record<string, CelestialEntityTone> = {
  Sun: "fire",
  Mars: "fire",
  Moon: "water",
  Neptune: "water",
  Pluto: "ji",
  Saturn: "earth",
  Jupiter: "quan",
  Venus: "wood",
  Mercury: "astro-air",
  Uranus: "astro-air",
  Asc: "quan",
  MC: "quan",
  Desc: "astro-air",
  IC: "earth",
  "North Node": "ke",
  "South Node": "earth",
  "Pars Fortuna": "lu",
};

const QIMEN_DOOR_TONE: Record<string, CelestialEntityTone> = {
  开门: "lu",
  休门: "water",
  生门: "lu",
  景门: "fire",
  伤门: "wood",
  杜门: "wood",
  死门: "ji",
  惊门: "ji",
};

const QIMEN_STAR_TONE: Record<string, CelestialEntityTone> = {
  天蓬: "water",
  天任: "earth",
  天冲: "wood",
  天辅: "wood",
  天英: "fire",
  天芮: "earth",
  天柱: "metal",
  天心: "metal",
  天禽: "earth",
};

/**
 * 为命理与星象词条解析原生矿石彩墨色相与分类标签：
 * - 四化（禄/权/科/忌）优先级最高，确保「文曲化忌」「武曲化禄」直观区分吉忌；
 * - 干支与天干五行依木/火/土/金/水原生着色；
 * - 紫微星曜、西占行星/星座、奇门八门九星依各自古法五行与四元素归色。
 */
export function resolveCelestialEntityTone(match: string, rule: CitationRule): CelestialToneMeta {
  if (match.includes("化忌")) return { tone: "ji", category: "紫微·化忌" };
  if (match.includes("化禄")) return { tone: "lu", category: "紫微·化禄" };
  if (match.includes("化权")) return { tone: "quan", category: "紫微·化权" };
  if (match.includes("化科")) return { tone: "ke", category: "紫微·化科" };

  if (rule.kind === "bazi") {
    const stemHit = /[甲乙丙丁戊己庚辛壬癸]/.exec(match);
    if (stemHit) {
      const tone = STEM_TONE[stemHit[0]] ?? "accent";
      return { tone, category: TONE_LABEL[tone] };
    }
    const branchHit = /[子丑寅卯辰巳午未申酉戌亥]/.exec(match);
    if (branchHit) {
      const tone = BRANCH_TONE[branchHit[0]] ?? "accent";
      return { tone, category: TONE_LABEL[tone] };
    }
    if (/木/.test(match)) return { tone: "wood", category: "五行·木" };
    if (/火/.test(match)) return { tone: "fire", category: "五行·火" };
    if (/土/.test(match)) return { tone: "earth", category: "五行·土" };
    if (/金/.test(match)) return { tone: "metal", category: "五行·金" };
    if (/水/.test(match)) return { tone: "water", category: "五行·水" };
    if (/正官|偏官|七杀/.test(match)) return { tone: "metal", category: "八字·官杀" };
    if (/正财|偏财|财格/.test(match)) return { tone: "quan", category: "八字·财星" };
    if (/正印|偏印/.test(match)) return { tone: "water", category: "八字·印星" };
    if (/食神|伤官/.test(match)) return { tone: "fire", category: "八字·食伤" };
    if (/比肩|劫财/.test(match)) return { tone: "wood", category: "八字·比劫" };
    if (/大运|流年/.test(match)) return { tone: "quan", category: "八字·岁运" };
    return { tone: "earth", category: "四柱八字" };
  }

  if (rule.kind === "ziwei") {
    for (const [star, tone] of Object.entries(ZIWEI_STAR_TONE)) {
      if (match.includes(star)) {
        return { tone, category: "紫微·星曜" };
      }
    }
    if (match.includes("宫")) {
      return { tone: match === "命宫" || match === "官禄宫" ? "quan" : "ke", category: "紫微·宫位" };
    }
    return { tone: "ke", category: "紫微斗数" };
  }

  if (rule.kind === "astrology" || rule.kind === "synastry") {
    if (rule.entityKey && ASTRO_PLANET_TONE[rule.entityKey]) {
      const tone = ASTRO_PLANET_TONE[rule.entityKey];
      return { tone, category: rule.entityType === "aspect" ? "星盘·相位" : "星盘·星体" };
    }
    if (/白羊|狮子|射手/.test(match)) return { tone: "fire", category: "星盘·火象" };
    if (/金牛|处女|摩羯/.test(match)) return { tone: "earth", category: "星盘·土象" };
    if (/双子|天秤|水瓶/.test(match)) return { tone: "astro-air", category: "星盘·风象" };
    if (/巨蟹|天蝎|双鱼/.test(match)) return { tone: "water", category: "星盘·水象" };
    if (rule.entityType === "aspect") {
      return { tone: /刑|冲/.test(match) ? "ji" : "lu", category: "星盘·相位" };
    }
    return { tone: "astro-air", category: rule.kind === "synastry" ? "关系合盘" : "西洋占星" };
  }

  if (rule.kind === "qimen") {
    if (QIMEN_DOOR_TONE[match]) return { tone: QIMEN_DOOR_TONE[match], category: "奇门·八门" };
    if (QIMEN_STAR_TONE[match]) return { tone: QIMEN_STAR_TONE[match], category: "奇门·九星" };
    if (/值符|三奇/.test(match)) return { tone: "quan", category: "奇门·格局" };
    if (/值使|伏吟|反吟/.test(match)) return { tone: "ji", category: "奇门·格局" };
    return { tone: "earth", category: "奇门遁甲" };
  }

  if (rule.kind === "guazhan") {
    return { tone: /世爻|用神/.test(match) ? "quan" : "wood", category: "周易六爻" };
  }

  if (rule.kind === "liureng-gods" || rule.kind === "taiyi") {
    return { tone: "water", category: rule.kind === "taiyi" ? "太乙神数" : "大六壬" };
  }

  if (rule.kind === "india" || rule.kind === "qizhengkin") {
    return { tone: "quan", category: rule.kind === "india" ? "印度占星" : "七政四余" };
  }

  return { tone: "accent", category: "本地术数" };
}
