import {
  ANALYSIS_CASE_TECHNIQUES,
  ORIGINAL_MOUNTABLE_TECHNIQUES,
  originalTechniqueLabel,
} from "../ai/originalTechniqueRegistry";
import { isDirectedFigureKey } from "../direction/directedFigureSettings";

export interface TechniqueDefinition {
  key: string;
  name: string;
  category: "western" | "eastern" | "vedic" | "divination";
  description: string;
  defaultChecked?: boolean;
  /** 对应星阙原版技法键（用于挂载原版模块快照）；结构化构建器已覆盖时省略。 */
  originalKey?: string;
}

/** 默认挂载之五大核心学术技法：占星、八字、紫微斗数、七政四余、印度占星 */
export const DEFAULT_TECHNIQUE_KEYS = ["natal", "bazi", "ziwei", "qizheng", "vedic"];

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
    defaultChecked: true,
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
 * 结构化构建器已覆盖的原版技法键（`原版键 → 核心条目 key`）。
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
export const CORE_KEY_SET = new Set(CORE_TECHNIQUES.map((item) => item.key));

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
export const ORIGINAL_SNAPSHOT_TECHNIQUES: TechniqueDefinition[] = [...new Set([...ORIGINAL_MOUNTABLE_TECHNIQUES, "huangli", "tongshu"])]
  .filter((originalKey) => {
    const coveredCore = ORIGINAL_COVERED_BY_CORE[originalKey];
    if (coveredCore && CORE_KEY_SET.has(coveredCore)) return false;
    return !CORE_KEY_SET.has(originalKey);
  })
  .map((originalKey) => ({
    key: originalKey,
    name: originalTechniqueLabel(originalKey),
    category: categoryForOriginalTechnique(originalKey),
    description: isDirectedFigureKey(originalKey)
      ? "按当前命盘和保存的设置自动计算，结果只用于本次 AI 上下文"
      : "模块快照：在该技法页完成真实排盘后自动挂载（未成盘则显示未就绪）",
    defaultChecked: false,
    originalKey,
  }));

/**
 * AI 挂载目录 = 结构化构建器覆盖的核心技法 + 原版其余可挂载技法（快照）。
 * 顺序：核心在前、原版补充在后，保持既有 UI 与测试对核心条目顺序的依赖。
 */
export const SUPPORTED_TECHNIQUES: TechniqueDefinition[] = [
  ...CORE_TECHNIQUES,
  ...ORIGINAL_SNAPSHOT_TECHNIQUES,
];

export const ZH_ZODIAC: Record<string, string> = {
  Aries: "白羊座", Taurus: "金牛座", Gemini: "双子座", Cancer: "巨蟹座",
  Leo: "狮子座", Virgo: "处女座", Libra: "天秤座", Scorpio: "天蝎座",
  Sagittarius: "射手座", Capricorn: "摩羯座", Aquarius: "水瓶座", Pisces: "双鱼座",
};

export const ZH_PLANETS: Record<string, string> = {
  Sun: "太阳 ☉", Moon: "月亮 ☽", Mercury: "水星 ☿", Venus: "金星 ♀",
  Mars: "火星 ♂", Jupiter: "木星 ♃", Saturn: "土星 ♄", Uranus: "天王星 ♅",
  Neptune: "海王星 ♆", Pluto: "冥王星 ♇", "North Node": "北交点 ☊",
  "South Node": "南交点 ☋", "Pars Fortuna": "幸运点 ⨁", Chiron: "凯龙星 ⚷",
  Asc: "上升命度 ASC", MC: "天顶中天 MC", Desc: "下降点 DSC", IC: "天底 IC",
};

export const ZH_ASPECTS: Record<string, string> = {
  Conjunction: "合相 0°", Opposition: "冲相 180°", Trine: "三分拱相 120°",
  Square: "四分刑相 90°", Sextile: "六合 60°", Quincunx: "梅花补角 150°",
  Semisquare: "半刑 45°", Sesquiquadrate: "补八分相 135°",
};

export function formatDegree(deg?: unknown): string {
  if (deg === undefined || deg === null) return "";
  const num = typeof deg === "number" ? deg : typeof deg === "string" ? Number(deg) : Number.NaN;
  if (Number.isNaN(num)) return "";
  const normalized = ((num % 30) + 30) % 30;
  const d = Math.floor(normalized);
  const m = Math.floor((normalized - d) * 60);
  return `${d}°${String(m).padStart(2, "0")}'`;
}
