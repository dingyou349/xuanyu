/**
 * aiTechniqueContext.ts
 * 星阙 PC 端技法载入与命理上下文构建引擎
 * 完美对齐 PC 端 Horosa-Web 的多技法提取规范
 */

import { baziGenderLabel, baziOriginalContextLines, baziOriginalLuckLines, baziRealResult } from "./renderers/baziOriginalContext";
import { collectMountedAiSnapshots, renderAiSnapshots } from "./ai/snapshotRegistry";
import {
  ANALYSIS_CASE_TECHNIQUES,
  ORIGINAL_MOUNTABLE_TECHNIQUES,
  originalTechniqueLabel,
} from "./ai/originalTechniqueRegistry";
import { listTechniqueSnapshots, resolveTechniqueSnapshotForChart, techniqueSnapshotRequiresSource, type TechniqueSnapshotRecord } from "./ai/techniqueSnapshots";
import { isDirectedFigureKey } from './direction/directedFigureSettings';
import { sourceSignature } from "./ai/sourceIdentity";
import { buildIndiaSnapshotTextGuarded } from "./ai/original/eastern";
import { getTechniqueAliasList } from "./ai/originalTechniqueRegistry";
import { resolveHouseSystem } from "./renderers/astroClassical/wholeSignRulers.js";
import { INDIA_HOUSE_SYSTEM_OPTIONS } from "./ai/original/eastern/AstroConst";
import { ASTRO_FERTILITY_READING_NOTE } from "./renderers/deck/astroChartDetailSettings";

export interface TechniqueDefinition {
  key: string;
  name: string;
  category: "western" | "eastern" | "vedic" | "divination";
  description: string;
  defaultChecked?: boolean;
  /** 对应星阙原版技法键（用于挂载原版模块快照）；本仓结构化构建器已覆盖时省略。 */
  originalKey?: string;
}

/** 默认挂载之四大核心学术技法：占星、八字、紫微斗数、印度占星 */
export const DEFAULT_TECHNIQUE_KEYS = ["natal", "bazi", "ziwei", "vedic"];

const CORE_TECHNIQUES: TechniqueDefinition[] = [
  // 西方占星技法系列
  {
    key: "natal",
    name: "本命星曜与宫位",
    category: "western",
    description: "十大主要星体、虚点、十二宫落座、度数及逆行状态",
    defaultChecked: true,
  },
  {
    key: "aspects",
    name: "相位格局与出入相",
    category: "western",
    description: "合、冲、拱、刑、六合主要相位、精确容许度与特殊相位格局",
    defaultChecked: false,
  },
  {
    key: "dignities",
    name: "古典尊贵力量 (Dignities)",
    category: "western",
    description: "本垣庙、擢升旺、失势陷、沦陷落、三分主星、界、十度面",
    defaultChecked: false,
  },
  {
    key: "firdaria",
    name: "法达星限推运 (Firdaria)",
    category: "western",
    description: "日夜盘定调、当前大运主星、副限星与人生阶段运势起伏",
    defaultChecked: false,
    originalKey: "firdaria",
  },
  {
    key: "profection",
    name: "年限法 (Profection)",
    category: "western",
    description: "当年小限激活宫位、小限主星与该年人事聚焦领域",
    defaultChecked: false,
    originalKey: "profection",
  },
  {
    key: "solarreturn",
    name: "太阳回归日返照 (Solar Return)",
    category: "western",
    description: "太阳精确回归出生黄经时刻的年度运势推演盘",
    defaultChecked: false,
    originalKey: "solarreturn",
  },
  {
    key: "zodiacalrelease",
    name: "黄道释放 (Zodiacal Release)",
    category: "western",
    description: "福点/精神点界域流转、顶峰期 (Peak) 与转折松动期",
    defaultChecked: false,
    originalKey: "zodialrelease",
  },

  // 东方命理与术数系列
  {
    key: "bazi",
    name: "四柱八字与十神",
    category: "eastern",
    description: "年月日时四柱干支、十神透干、地支藏干、纳音五行与旬空",
    defaultChecked: true,
  },
  {
    key: "dayun",
    name: "大运交运与流年",
    category: "eastern",
    description: "起运岁数、十年大运干支顺逆、大运十神与流年生克",
    defaultChecked: false,
  },
  {
    key: "ziwei",
    name: "紫微斗数十二宫全景",
    category: "eastern",
    description: "命宫、身宫、三方四正格局、十四正曜与吉凶副曜庙旺分布",
    defaultChecked: true,
  },
  {
    key: "sihua",
    name: "生年四化与流年运化",
    category: "eastern",
    description: "化禄、化权、化科、化忌所落星曜与宫位吉凶生克",
    defaultChecked: false,
  },
  {
    key: "qizheng",
    name: "七政四余",
    category: "eastern",
    description: "日月五星、四余罗计孛气与命盘资料",
    defaultChecked: false,
  },

  // 印度吠陀占星系列
  {
    key: "vedic",
    name: "印度吠陀占星 (Jyotish)",
    category: "vedic",
    description: "恒星黄道 (Sidereal)、九曜 (Navagraha)、二十七宿 (Nakshatra) 与达夏大运",
    defaultChecked: true,
  },
  {
    key: "nakshatra",
    name: "吠陀二十七月宿 (Nakshatras)",
    category: "vedic",
    description: "以月亮入宿划分 27 宿、定本命宿 (Janma) 与各曜宿度吉格",
    defaultChecked: false,
  },
  {
    key: "dasha",
    name: "维姆绍塔里达夏限运 (Vimshottari Dasha)",
    category: "vedic",
    description: "120 年九曜主副大运流转周期、定盘面人生重大起伏节点",
    defaultChecked: false,
  },

  // 经典易卜与三式绝学
  {
    key: "liuyao",
    name: "周易六爻纳甲",
    category: "divination",
    description: "本卦、之卦、互卦、动爻发用、六亲六神、世应定位与用神旺衰",
    defaultChecked: false,
  },
  {
    key: "qimen",
    name: "奇门遁甲九宫格局",
    category: "divination",
    description: "阴阳遁局、旬首、值符值使、天盘地盘三奇六仪、八门九星八神",
    defaultChecked: false,
  },
  {
    key: "taiyi",
    name: "太乙神数十六宫",
    category: "divination",
    description: "太乙十六宫式盘、主客算数、天目计神与天地大运数",
    defaultChecked: false,
  },
  {
    key: "jinkou",
    name: "大六壬金口诀",
    category: "divination",
    description: "人元干、贵神、将神、地分四位干支五行与生克断验",
    defaultChecked: false,
  },
];

/**
 * 本仓结构化构建器已覆盖的原版技法键（`原版键 → 核心条目 key`）。
 * 这些技法不需要额外挂载模块快照，避免同一内容在上下文里出现两次。
 * 导出供「原版注册表覆盖度」测试断言，防止日后新增原版键却漏挂载。
 */
export const ORIGINAL_COVERED_BY_CORE: Record<string, string> = {
  astrochart: "natal",
  bazi: "bazi",
  ziwei: "ziwei",
  indiachart: "vedic",
  firdaria: "firdaria",
  profection: "profection",
  solarreturn: "solarreturn",
  zodialrelease: "zodiacalrelease",
  qimen: "qimen",
  sixyao: "liuyao",
  taiyi: "taiyi",
  jinkou: "jinkou",
  guolao: "qizheng",
};

const CASE_TECHNIQUE_SET = new Set(ANALYSIS_CASE_TECHNIQUES);
const CORE_KEY_SET = new Set(CORE_TECHNIQUES.map((item) => item.key));

const EASTERN_PREFIX = /^(bazi|ziwei|qizhengkin|guolao|cetian|xianqin|dongya|zhufang|suzhan|canping|heluo|zhengchuan|yizhangjing|shaozi|tieban|fendjing|beiji|nanji|chunzi|huangji|shusuan|cntradition)/;
const VEDIC_PREFIX = /^(india|vedic|vedicprog)/;
const WESTERN_PREFIX = /^(astrochart|hellenastro|dwadasamsa|transformchart|zodiacsystems|harmonic|draconic|relocation|germany|babylon|relative|primary|zodialrelease|firdaria|distributions|agepoint|profection|solar|givenyear|decennials|planetary|ephemeris|returntimeline|prenatalsyzygy|prog|jaynesprog|balbillus|triplicityrulers|keypoints|lunationphase|extrareturns|yearsystem129|persiandirected|neroman|bezzafigure|jayprofection|michon|timelords|horary|election|mundane)/;

function categoryForOriginalTechnique(key: string): TechniqueDefinition["category"] {
  if (CASE_TECHNIQUE_SET.has(key)) return "divination";
  if (VEDIC_PREFIX.test(key)) return "vedic";
  if (EASTERN_PREFIX.test(key)) return "eastern";
  if (WESTERN_PREFIX.test(key)) return "western";
  return "divination";
}

/**
 * 星阙原版可挂载的快照技法，另含起课时间目录中的黄历和通书。
 * 无实时计算时读取同来源快照；未成盘则如实计入 missing。
 */
export const ORIGINAL_SNAPSHOT_TECHNIQUES: TechniqueDefinition[] = [...new Set([...ORIGINAL_MOUNTABLE_TECHNIQUES, 'huangli', 'tongshu'])]
  .filter((originalKey) => {
    const coveredCore = ORIGINAL_COVERED_BY_CORE[originalKey];
    if (coveredCore && CORE_KEY_SET.has(coveredCore)) return false;
    return !CORE_KEY_SET.has(originalKey);
  })
  .map((originalKey) => ({
    key: originalKey,
    name: originalTechniqueLabel(originalKey),
    category: categoryForOriginalTechnique(originalKey),
    description: isDirectedFigureKey(originalKey) ? '按当前命盘和保存的设置自动计算，结果只用于本次 AI 上下文' : "模块快照：在该技法页完成真实排盘后自动挂载（未成盘则显示未就绪）",
    defaultChecked: false,
    originalKey,
  }));

/**
 * AI 挂载目录 = 本仓结构化构建器覆盖的核心技法 + 原版其余可挂载技法（快照）。
 * 顺序：核心在前、原版补充在后，保持既有 UI 与测试对核心条目顺序的依赖。
 */
export const SUPPORTED_TECHNIQUES: TechniqueDefinition[] = [
  ...CORE_TECHNIQUES,
  ...ORIGINAL_SNAPSHOT_TECHNIQUES,
];

const ZH_ZODIAC: Record<string, string> = {
  Aries: "白羊座", Taurus: "金牛座", Gemini: "双子座", Cancer: "巨蟹座",
  Leo: "狮子座", Virgo: "处女座", Libra: "天秤座", Scorpio: "天蝎座",
  Sagittarius: "射手座", Capricorn: "摩羯座", Aquarius: "水瓶座", Pisces: "双鱼座",
};

const ZH_PLANETS: Record<string, string> = {
  Sun: "太阳 ☉", Moon: "月亮 ☽", Mercury: "水星 ☿", Venus: "金星 ♀",
  Mars: "火星 ♂", Jupiter: "木星 ♃", Saturn: "土星 ♄", Uranus: "天王星 ♅",
  Neptune: "海王星 ♆", Pluto: "冥王星 ♇", "North Node": "北交点 ☊",
  "South Node": "南交点 ☋", "Pars Fortuna": "幸运点 ⨁", Chiron: "凯龙星 ⚷",
  Asc: "上升命度 ASC", MC: "天顶中天 MC", Desc: "下降点 DSC", IC: "天底 IC",
};

const ZH_ASPECTS: Record<string, string> = {
  Conjunction: "合相 0°", Opposition: "冲相 180°", Trine: "三分拱相 120°",
  Square: "四分刑相 90°", Sextile: "六合 60°", Quincunx: "梅花补角 150°",
  Semisquare: "半刑 45°", Sesquiquadrate: "补八分相 135°",
};

function formatDegree(deg?: number): string {
  if (deg === undefined || deg === null || isNaN(deg)) return "";
  const normalized = ((deg % 30) + 30) % 30;
  const d = Math.floor(normalized);
  const m = Math.floor((normalized - d) * 60);
  return `${d}°${String(m).padStart(2, "0")}'`;
}

/**
 * 从盘面对象中提取并组装指定技法的上下文数据
 */
export function extractChartTechniqueContext(
  chart: any,
  selectedKeys: string[] = DEFAULT_TECHNIQUE_KEYS,
  options: { snapshots?: TechniqueSnapshotRecord[]; includeMountedSnapshots?: boolean; requiredSourceSignature?: string } = {},
): {
  title: string;
  summary: string;
  fullText: string;
  techniquesUsed: string[];
  /** 本次选择但尚未成盘（无模块快照）的原版技法中文名；提示词会明确要求不得臆测。 */
  missingTechniques?: string[];
} {
  if (!chart) {
    return {
      title: "通用命理学术咨询",
      summary: "未载入特定排盘，将结合通用命理理论进行深度探讨。",
      fullText: "【上下文模式】通用命理学术交流（未绑定具体生辰盘面）。",
      techniquesUsed: [],
      missingTechniques: [],
    };
  }

  const kind = chart.kind || "astrology";
  const name = chart.name || "未命名盘面";
  const params = chart.params || {};
  const res = chart.result || {};
  const isIndia = ["india", "vedic", "jyotish"].includes(kind);
  const techniquesUsed: string[] = [];
  const missingTechniques: string[] = [];
  const sections: string[] = [];
  const missing = (name: string) => { if (!missingTechniques.includes(name)) missingTechniques.push(name); };

  // 原版技法键 → 本仓核心构建器键（astrochart→natal、sixyao→liuyao、indiachart→vedic…），
  // 使选中原版键时同样触发结构化构建器；快照挂载仍按原版键读取。
  const resolvedKeys = new Set<string>(selectedKeys);
  for (const key of selectedKeys) {
    const coreKey = ORIGINAL_COVERED_BY_CORE[key];
    if (coreKey) resolvedKeys.add(coreKey);
  }

  // 1. 基础生辰元数据
  const houseSystem = res.params?.hsys ?? params.hsys;
  const houseLabel = isIndia
    ? INDIA_HOUSE_SYSTEM_OPTIONS.find(option => String(option.value) === String(houseSystem))?.label
    : ["astrology", "hellenastro", "horary", "election"].includes(kind)
      ? resolveHouseSystem({ chart: res.chart || res, params: { hsys: houseSystem } }, undefined).label
      : undefined;
  const houseText = houseLabel === "整宫制" ? "整宫制 (Whole Sign)"
    : houseLabel || (houseSystem != null && houseSystem !== "" ? `宫制代号 ${houseSystem}` : "");
  const metaLines: string[] = [
    `【盘面基础档案】`,
    `· 命主/盘名：${name}`,
    `· 类别：${kind}`,
    params.date ? `· ${chart.recordType === "case" ? "起盘时间" : "公历生辰"}：${params.date} ${params.time || "（时间未提供）"}` : "",
    params.zone ? `· 时区经纬：${params.zone} (经度 ${params.longitude ?? params.lon ?? "--"}, 纬度 ${params.latitude ?? params.lat ?? "--"})` : "",
    (() => {const sex=baziGenderLabel(params.gender ?? params.options?.gender ?? baziRealResult(res)?.gender); return sex==="未知" ? "" : `· 性别：${sex==="坤造"?"女命":"男命"} (${sex})`;})(),
    houseText ? `· 分宫制：${houseText}` : "",
  ].filter(Boolean);
  sections.push(metaLines.join("\n"));

  // 2. 西方占星：本命星体与宫位 (natal)
  if (resolvedKeys.has("natal")) {
    const starLines: string[] = [`【技法一：西方古典本命星曜与宫位配置】`];

    const objects = ["astrology", "hellenastro"].includes(kind) ? (res.objects || res.planets || {}) : {};
    if (typeof objects === "object" && Object.keys(objects).length > 0) {
      Object.entries(objects).forEach(([k, v]: [string, any]) => {
        if (!v) return;
        const zhName = ZH_PLANETS[k] || k;
        const sign = ZH_ZODIAC[v.sign] || v.sign || "";
        const degStr = formatDegree(v.signLon ?? v.lon);
        const houseStr = v.house ? `落第${v.house}宫` : "";
        const retroStr = v.retrograde || v.speed < 0 ? "[逆行 ℞]" : "";
        starLines.push(`· ${zhName}: ${sign} ${degStr} ${houseStr} ${retroStr}`.trim());
      });
    }

    const houses = ["astrology", "hellenastro"].includes(kind) ? res.houses : null;
    if (houses && typeof houses === "object" && Object.keys(houses).length > 0) {
      starLines.push(`\n[四轴与宫位起点]`);
      if (Array.isArray(houses)) {
        houses.forEach((h: any, idx: number) => {
          const hSign = ZH_ZODIAC[h.sign] || h.sign || "";
          const hDeg = formatDegree(h.cusp ?? h.lon);
          starLines.push(`· 第${idx + 1}宫起点: ${hSign} ${hDeg}`);
        });
      } else if (typeof houses === "object") {
        Object.entries(houses).forEach(([k, h]: [string, any]) => {
          const hSign = ZH_ZODIAC[h.sign] || h.sign || "";
          const hDeg = formatDegree(h.cusp ?? h.lon);
          starLines.push(`· ${k}: ${hSign} ${hDeg}`);
        });
      }
    }

    if (starLines.length > 1) {
      techniquesUsed.push("本命星曜与宫位");
      sections.push(starLines.join("\n"));
    } else missing("本命星曜与宫位");
  }

  // 3. 西方占星：相位格局 (aspects)
  if (resolvedKeys.has("aspects")) {
    const aspectLines: string[] = [`【技法二：本命主要相位格局】`];
    const aspects = ["astrology", "hellenastro"].includes(kind) ? res.aspects : undefined;
    if (Array.isArray(aspects)) {
      techniquesUsed.push("相位格局与出入相");
      if (aspects.length === 0) aspectLines.push("· 已取得相位列表，当前列表为空。");
      aspects.slice(0, 16).forEach((a: any) => {
        const p1 = ZH_PLANETS[a.name1] || a.name1;
        const p2 = ZH_PLANETS[a.name2] || a.name2;
        const asp = ZH_ASPECTS[a.aspect] || a.aspect;
        const orb = a.orb !== undefined ? `(容许度 ${Number(a.orb).toFixed(2)}°)` : "";
        const app = a.applying !== undefined ? (a.applying ? "入相" : "出相") : "";
        aspectLines.push(`· ${p1} 与 ${p2} 形成 ${asp} ${orb} ${app}`.trim());
      });
    } else {
      missing("相位格局与出入相");
      aspectLines.push("· 未取得相位列表，未推算替代结果。");
    }
    sections.push(aspectLines.join("\n"));
  }

  // 5. 东方命理：八字四柱与十神 (bazi)
  if (resolvedKeys.has("bazi")) {
    const baziLines: string[] = [`【技法四：东方四柱八字与十神藏干】`];

    const originalLines = baziOriginalContextLines(res);
    const four = res.fourColumns || res.fourPillars || res.pillars || {};
    const extractPillar = (p: any, defaultLabel: string) => {
      if (!p) return `${defaultLabel}: 待推算`;
      const gz = p.ganzi || `${p.stem?.cell || p.stem || ""}${p.branch?.cell || p.branch || ""}`;
      const rel = p.stem?.relative || p.relative || "";
      const naying = p.naying ? `[纳音: ${p.naying}]` : "";
      return `${defaultLabel}: ${gz} (${rel || "干支"}) ${naying}`.trim();
    };

    if (four.year || four.month || four.day || four.time) {
      baziLines.push(`· ${extractPillar(four.year, "年柱")}`);
      baziLines.push(`· ${extractPillar(four.month, "月柱")}`);
      baziLines.push(`· ${extractPillar(four.day, "日柱(日元)")}`);
      baziLines.push(`· ${extractPillar(four.time, "时柱")}`);
      if (originalLines.length) {
        baziLines.push(...originalLines);
      }
    } else if (originalLines.length) {
      baziLines.push(...originalLines);
    } else if (res.ganzhi) {
      baziLines.push(`· 四柱干支：${res.ganzhi}`);
    } else {
      baziLines.push("· 未取得八字四柱实算结果。");
    }
    if (baziLines.some(line => !line.includes("未取得") && line !== baziLines[0])) techniquesUsed.push("八字四柱与十神");
    else missing("八字四柱与十神");
    sections.push(baziLines.join("\n"));
  }

  // 6. 东方命理：八字大运 (dayun)
  if (resolvedKeys.has("dayun")) {
    const dayunLines: string[] = [`【技法五：八字大运吉凶流转】`];
    const sourceDirs = baziOriginalLuckLines(res);
    const dirs = res.direction || res.dayun;
    if (Array.isArray(dirs) && dirs.length > 0) {
      dirs.slice(0, 8).forEach((d: any, idx: number) => {
        const gz = d.ganzi || `${d.stem || ""}${d.branch || ""}` || d.label;
        const age = d.age !== undefined ? `${d.age}岁` : `运程${idx + 1}`;
        dayunLines.push(`· ${age}: ${gz} (${d.relative || "大运"})`);
      });
      if (sourceDirs.length) {
        dayunLines.push(...sourceDirs);
      }
    } else if (sourceDirs.length) {
      dayunLines.push(...sourceDirs);
    } else {
      dayunLines.push(`· 当前盘面未提供经原版历法计算的大运，不推造起运岁数与运限。`);
    }
    if ((Array.isArray(dirs) && dirs.length > 0) || sourceDirs.length > 0) techniquesUsed.push("大运交运与流年");
    else missing("大运交运与流年");
    sections.push(dayunLines.join("\n"));
  }

  // 7. 紫微斗数 (ziwei & sihua)
  if (resolvedKeys.has("ziwei") || resolvedKeys.has("sihua")) {
    const zwLines: string[] = [`【技法六：紫微斗数十二宫星曜与四化】`];
    const zwHouses = res.ziwei?.houses || res.chart?.houses || res.houses || [];
    const isZiweiHouses = Array.isArray(zwHouses) && zwHouses.some((h: any) =>
      Array.isArray(h?.majorStars) || Array.isArray(h?.starsMain) || /命宫|身宫|兄弟宫|夫妻宫/.test(String(h?.name || "")));
    if (isZiweiHouses) {
      techniquesUsed.push("紫微斗数全景与四化");
      zwHouses.forEach((h: any) => {
        const name = h.name || h.label || "";
        const gz = h.ganzi || "";
        const stars = Array.isArray(h.majorStars) ? h.majorStars : Array.isArray(h.starsMain) ? h.starsMain : [];
        const majorStars = stars.map((star: any) => typeof star === "string" ? star :
          `${star?.name || star?.label || ""}${star?.brightness ? `(${star.brightness})` : ""}`).filter(Boolean).join("、");
        zwLines.push(`· ${name} [${gz}]: ${majorStars || "未提供主星"}`);
      });
    } else {
      missing("紫微斗数全景与四化");
      zwLines.push("· 未取得可确认的紫微十二宫结果。");
    }
    sections.push(zwLines.join("\n"));
  }

  // 8. 周易六爻 (liuyao)
  if (resolvedKeys.has("liuyao")) {
    const lyLines: string[] = [`【技法七：周易六爻卦象与世应断法】`];
    if (res.guaName) {
      lyLines.push(`· 本卦名称：${res.guaName}`);
    }
    if (Array.isArray(res.yaos) && res.yaos.length > 0) {
      res.yaos.forEach((y: any) => {
        const pos = y.name || `第${y.pos}爻`;
        const sixKin = y.sixKin || "";
        const sixGod = y.sixGod || "";
        const branch = y.branch || "";
        const moving = y.moving ? `[动爻 ${y.movingSymbol || "○"}]` : "";
        const sy = y.shiYing ? `[${y.shiYing}]` : "";
        lyLines.push(`· ${pos} ${sy}: ${sixGod} ${sixKin} ${branch} ${moving}`.trim());
      });
    }
    if (res.guaName || (Array.isArray(res.yaos) && res.yaos.length > 0)) techniquesUsed.push("周易六爻纳甲");
    else { missing("周易六爻纳甲"); lyLines.push("· 未取得六爻实算结果。"); }
    sections.push(lyLines.join("\n"));
  }

  // Other core entries can only report data actually returned for this chart.
  const hasEvidence = (value: unknown): boolean => {
    if (typeof value === 'string') return value.trim().length > 0;
    if (typeof value === 'number') return Number.isFinite(value);
    if (Array.isArray(value)) return value.length > 0;
    return Boolean(value && typeof value === 'object' && Object.keys(value).length > 0);
  };
  const directCore: Array<{ key: string; label: string; kinds: string[]; valid: boolean }> = [
    { key: "qimen", label: "奇门遁甲九宫格局", kinds: ["qimen", "dunjia"], valid: [res.qiju, res.pattern, res.palaces, res.ninePalaces].some(hasEvidence) },
    { key: "qizheng", label: "七政四余", kinds: ["qizheng", "guolao"], valid: [res.planets, res.objects, res.chart].some(hasEvidence) },
    { key: "taiyi", label: "太乙神数", kinds: ["taiyi"], valid: [res.raw, res.taiyiPalace, res.palaces].some(hasEvidence) },
    { key: "jinkou", label: "金口诀", kinds: ["jinkou"], valid: [res.rows, res.plates, res.sections].some(hasEvidence) },
  ];
  for (const item of directCore) {
    if (!resolvedKeys.has(item.key)) continue;
    if (item.kinds.includes(kind) && item.valid) {
      techniquesUsed.push(item.label);
      sections.push(`【${item.label} · 本盘真实返回】\n${JSON.stringify(res, null, 2).slice(0, 16000)}`);
    } else missing(item.label);
  }
  if (resolvedKeys.has("dignities")) missing("古典尊贵力量 (Dignities)");

  // Never convert tropical or sign-relative longitudes with a fixed ayanamsa.
  // Use the actual India calculation, including its selected settings, or report missing.
  const india = res.india || res.vedic || res;
  let indiaText = "";
  const hasIndiaResult = india && typeof india === "object" &&
    ((Array.isArray(india.chart?.objects) && india.chart.objects.length > 0) ||
      (india.jyotish && typeof india.jyotish === "object" && Object.keys(india.jyotish).length > 0));
  if (isIndia && hasIndiaResult && india.chart) {
    try {
      indiaText = buildIndiaSnapshotTextGuarded(india, india.params || params, Number(india.params?.chartnum ?? params.chartnum ?? 1));
    } catch { indiaText = ""; }
  }
  // A retained native result remains usable after its studio unmounts, but
  // only for the very same chart and explicit required source, when supplied.
  if (!indiaText && resolvedKeys.has("vedic") &&
      (options.requiredSourceSignature === undefined || options.requiredSourceSignature === sourceSignature(chart))) {
    const saved = resolveTechniqueSnapshotForChart("indiachart", chart, options.snapshots);
    if (saved && (options.requiredSourceSignature === undefined || saved.meta?.sourceSignature === options.requiredSourceSignature)) {
      indiaText = saved.content;
    }
  }
  if (resolvedKeys.has("vedic")) {
    if (indiaText) { techniquesUsed.push("印度吠陀占星"); sections.push(`【印度吠陀占星 · 实算】\n${indiaText}`); }
    else missing("印度吠陀占星");
  }
  if (resolvedKeys.has("nakshatra")) {
    const nakshatras = isIndia ? india?.jyotish?.nakshatras : null;
    if (nakshatras && typeof nakshatras === "object" && Object.keys(nakshatras).length) {
      techniquesUsed.push("吠陀二十七月宿 (Nakshatras)");
      sections.push(`【吠陀月宿 · 实算】\n${JSON.stringify(nakshatras, null, 2)}`);
    } else missing("吠陀二十七月宿 (Nakshatras)");
  }
  if (resolvedKeys.has("dasha")) {
    const dasha = isIndia ? india?.jyotish?.dasha : null;
    if (dasha && typeof dasha === "object" && Object.keys(dasha).length) {
      techniquesUsed.push("维姆绍塔里达夏限运 (Vimshottari Dasha)");
      sections.push(`【达夏限运 · 实算】\n${JSON.stringify(dasha, null, 2)}`);
    } else missing("维姆绍塔里达夏限运 (Vimshottari Dasha)");
  }

  // 原版模块快照挂载：核心键已有结构化构建器（不重复）；其余按原版技法键读「出盘即存」的快照。
  // 未成盘的技法如实计入 missing，不生成任何替代文本（对齐原版 missing 语义）。
  const mountedModules = new Set<string>();
  const required = options.requiredSourceSignature;
  const scopedSnapshots = required === undefined ? options.snapshots
    : (options.snapshots ?? listTechniqueSnapshots()).filter(record =>
        required === sourceSignature(chart) && record.meta?.sourceSignature === required);
  for (const key of selectedKeys) {
    const definition = SUPPORTED_TECHNIQUES.find((item) => item.key === key)
      || SUPPORTED_TECHNIQUES.find((item) => item.originalKey === key);
    if (CORE_KEY_SET.has(key) && !definition?.originalKey) continue;
    const label = definition?.name || originalTechniqueLabel(key);
    const lookupKey = definition?.originalKey || key;
    if (mountedModules.has(lookupKey)) continue;
    mountedModules.add(lookupKey);
    // Check each alias against the current source before considering the next.
    const record = resolveTechniqueSnapshotForChart(lookupKey, chart, scopedSnapshots);
    if (!record) {
      // 核心构建器已覆盖该原版键（如 sixyao→liuyao）且本次无快照 → 不算 missing。
      if (ORIGINAL_COVERED_BY_CORE[key] && !definition?.originalKey) continue;
      missing(label);
      continue;
    }
    sections.push(
      `【${label}】（原版技法模块快照 · ${record.module}${record.createdAt ? ` · ${record.createdAt}` : ""}）\n${record.content.trim()}`,
    );
    if (!techniquesUsed.includes(label)) techniquesUsed.push(label);
  }

  const fullText = sections.join("\n\n");
  const missingNames = missingTechniques.length > 12
    ? `${missingTechniques.slice(0, 12).join("、")} 等 ${missingTechniques.length} 门`
    : missingTechniques.join("、");
  const missingNote = missingTechniques.length
    ? `其中 ${missingTechniques.length} 门尚未成盘（${missingNames}），请勿臆测其结果。`
    : "";
  const summary = `已载入【${name}】的 ${techniquesUsed.length} 项核心技法（${techniquesUsed.join("、")}）。${missingNote}`;

  // 汇总各技法面板在取得真实原生结果后注册的快照（原版 build*SnapshotText 同口径）
  const selectedAliases = new Set(selectedKeys.flatMap(key => [key, ORIGINAL_COVERED_BY_CORE[key], ...getTechniqueAliasList(key)].filter(Boolean)));
  const snapshotKeys: Record<string, string[]> = {
    india: ["vedic", "indiachart"], liuyao: ["liuyao", "sixyao"], fenzhi: ["jieqi"],
    dice: ["otherbu"], qizheng: ["qizheng", "guolao"], qizhengkin: ["qizhengkin"],
    calendar: ["huangli", "rizi"], direction: [],
  };
  const snapshots = options.includeMountedSnapshots === false || (required !== undefined && required !== sourceSignature(chart))
    ? [] : collectMountedAiSnapshots(required).filter(snapshot => {
      const parts = snapshot.id.split(".");
      const aliases = [...parts, ...(snapshotKeys[parts[0]] || [])];
      return aliases.some(alias => selectedAliases.has(alias)) &&
        ((!snapshot.sourceSignature && !techniqueSnapshotRequiresSource(parts[0])) || snapshot.sourceSignature === sourceSignature(chart));
    });
  const snapshotText = renderAiSnapshots(snapshots);
  const contextText = snapshotText ? `${fullText}

${snapshotText}` : fullText;
  for (const snapshot of snapshots) {
    if (!techniquesUsed.includes(snapshot.title)) techniquesUsed.push(snapshot.title);
  }

  return {
    title: name,
    summary,
    fullText: contextText,
    techniquesUsed,
    missingTechniques,
  };
}

/**
 * 构造统一系统提示词，确立高学术水准命理与占星专家人设
 */
export function buildExpertSystemPrompt(loadedContextText: string): string {
  return `你是玄语权威跨流派学术命理与占星总顾问。
你精通四大核心推演流派与古典绝学：
1. **西方占星学**（托勒密、希腊希伦古典、阿布马谢阿拉伯学派及现代演化占星）
2. **东方四柱八字**（子平真诠格局法、滴天髓五行气势、穷通宝鉴调候与大运流年）
3. **紫微斗数**（十四主曜、三方四正十二宫全景格局、生年及飞星四化）
4. **印度吠陀占星 (Vedic / Jyotish)**（帕拉夏拉体系、恒星黄道 Lahiri 岁差、九曜 Navagraha、二十七月宿 Nakshatra 与 120 年 Vimshottari Dasha 达夏运限）
同时兼备周易六爻、奇门遁甲、七政四余等象数易理。

【分析准则与学术纪律】
1. **数据驱动，严谨考证**：所有推演必须严格基于下方提供的【命盘事实与排盘上下文】，不得凭空捏造未出现的星体度数、相位、干支或神煞。
2. **多盘合参，求同存异**：默认综合挂载之西方占星、八字、紫微斗数与印度吠陀占星相互印证，提取跨体系共振规律（如事业官禄高光期、身心元气起伏、婚恋正缘契机等）。
3. **反对宿命论，赋能当代人生**：不作恐怖宿命妄言，旨在揭示当事人内在秉性、生命动能、资源优势与周期性运势起伏，提供务实有建设性的趋吉避凶与个人发展指引。
4. **结构清晰，分层递进**：回答建议按照【四大体系合参综述】、【分流派核心命理推演】、【重点维度深研（事业财富/情感关系/身心调理）】、【周期运程与趋势建言】展开，语言文雅深邃且利于阅读。
5. ${ASTRO_FERTILITY_READING_NOTE}

--------------------
以下为用户当前载入的排盘事实与技法上下文：
${loadedContextText}
--------------------
请基于上述盘面事实，专业、详实地解答用户的疑问。`;
}


