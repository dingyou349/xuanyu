import { SUPPORTED_TECHNIQUES, type TechniqueDefinition } from "../aiTechniqueContext";
import type { ObservationAiEvidenceSummary } from "../pages/home/observation/observationPrefs";
import type { Chart } from "../types";
import type { TechniquePreviewLayer } from "./AiTechniqueSelector";
import { TIMEPOINT_BATCH_TECHNIQUES } from "./caseTechniqueComputation";
import { mountTechniqueDisplayName } from "./mountTechniqueNames";

export interface WenceTechniquePreset {
  id: string;
  label: string;
  description: string;
  mode: "chart" | "case";
  keys: readonly string[];
}

export type WenceTechniqueChipStatus = "ready" | "loading" | "missing" | "idle";

export interface WenceTechniqueChipInfo {
  key: string;
  label: string;
  category: TechniqueDefinition["category"];
  categoryLabel: string;
  status: WenceTechniqueChipStatus;
  chars: number;
  snippet: string;
}

const TECHNIQUE_BY_KEY = new Map<string, TechniqueDefinition>(
  SUPPORTED_TECHNIQUES.map((item) => [item.key, item]),
);

const CATEGORY_LABELS: Record<TechniqueDefinition["category"], string> = {
  western: "西方占星",
  eastern: "东方命理",
  vedic: "印度吠陀",
  divination: "术数占断",
};

function filterValidKeys(keys: readonly string[]): string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const key of keys) {
    if (!seen.has(key) && TECHNIQUE_BY_KEY.has(key)) {
      seen.add(key);
      result.push(key);
    }
  }
  return result;
}

export const WENCE_CHART_PRESETS: readonly WenceTechniquePreset[] = [
  {
    id: "all-core",
    label: "五维全参",
    description: "占星、八字、紫微斗数、七政四余、印度占星五大核心合参",
    mode: "chart",
    keys: filterValidKeys(["natal", "bazi", "ziwei", "qizheng", "vedic"]),
  },
  {
    id: "eastern-deep",
    label: "东方命理",
    description: "八字大运 + 紫微四化 + 一掌经 + 七政",
    mode: "chart",
    keys: filterValidKeys(["bazi", "dayun", "ziwei", "sihua", "yizhangjing", "qizheng"]),
  },
  {
    id: "western-dir",
    label: "西方星运",
    description: "本命尊贵格局 + 法达/小限/太阳返照/黄道释放",
    mode: "chart",
    keys: filterValidKeys([
      "natal",
      "aspects",
      "dignities",
      "firdaria",
      "profection",
      "solarreturn",
      "zodiacalrelease",
    ]),
  },
  {
    id: "pair-love",
    label: "感情合盘",
    description: "双盘关系叠加 + 本命八字紫微合看",
    mode: "chart",
    keys: filterValidKeys(["relative", "natal", "bazi", "ziwei"]),
  },
  {
    id: "timing-luck",
    label: "择吉运势",
    description: "八字大运 + 紫微 + 演禽 + 黄历通书",
    mode: "chart",
    keys: filterValidKeys(["bazi", "dayun", "ziwei", "xianqin", "huangli", "tongshu"]),
  },
];

export const WENCE_CASE_PRESETS: readonly WenceTechniquePreset[] = [
  {
    id: "sanshi",
    label: "三式全断",
    description: "奇门遁甲 + 大六壬 + 太乙神数 + 金口诀",
    mode: "case",
    keys: filterValidKeys(["qimen", "liureng", "taiyi", "jinkou"]),
  },
  {
    id: "yijing",
    label: "周易起卦",
    description: "六爻纳甲 + 小六壬 + 小成图",
    mode: "case",
    keys: filterValidKeys(["liuyao", "xiaoliuren", "xiaochengtu"]),
  },
  {
    id: "zeri-case",
    label: "择日日课",
    description: "老黄历日课 + 通书择日 + 择日/卜卦盘",
    mode: "case",
    keys: filterValidKeys(["huangli", "tongshu", "election", "horary"]),
  },
  {
    id: "timepoint-all",
    label: "即时全算",
    description: "一键全量计算当前事盘可用术数",
    mode: "case",
    keys: filterValidKeys(TIMEPOINT_BATCH_TECHNIQUES),
  },
];

/**
 * 判断当前已选技法组合是否精确匹配某一预设方案。
 */
export function resolveActivePresetId(
  selectedTechniques: readonly string[],
  mode: "chart" | "case",
): string | null {
  const presets = mode === "case" ? WENCE_CASE_PRESETS : WENCE_CHART_PRESETS;
  const selected = new Set(selectedTechniques);
  for (const preset of presets) {
    if (
      preset.keys.length > 0 &&
      selected.size === preset.keys.length &&
      preset.keys.every((key) => selected.has(key))
    ) {
      return preset.id;
    }
  }
  return null;
}

export function resolveTechniqueDisplayLabel(key: string): string {
  const def = TECHNIQUE_BY_KEY.get(key);
  return def ? mountTechniqueDisplayName(def) : key;
}

const MENU_TO_TECHNIQUE_KEYS: Record<string, readonly string[]> = {
  bazi: ["bazi", "dayun"],
  ziwei: ["ziwei", "sihua"],
  guolao: ["qizheng"],
  indiachart: ["vedic", "dasha"],
  astrochart: ["natal", "aspects"],
  direction: ["firdaria", "profection", "solarreturn"],
  auxchart: ["germany"],
  shusuan: ["shaozi"],
  mingother: ["yizhangjing"],
  zeri: ["huanglizeri", "tianxing"],
  calendar: ["calendar", "huangli"],
  relativechart: ["relative"],
  sanshiunited: ["sanshiunited"],
  jieqichart: ["jieqi"],
  fengshui: ["fengshui"],
  tarot: ["tarot"],
  cnyibu: ["jinkou"],
  dunjia: ["qimen"],
  guazhan: ["liuyao"],
  liuyao: ["liuyao"],
  qimen: ["qimen"],
  liureng: ["liureng"],
  taiyi: ["taiyi"],
};

/**
 * 将观象偏好菜单或溯源证据的 menuId 映射为问策支持挂载的技法键列表。
 */
export function mapObservationMenusToTechniques(
  menus: readonly string[],
  evidences?: readonly ObservationAiEvidenceSummary[],
): string[] {
  const collected: string[] = [];
  const appendMenu = (menuId: string) => {
    const mapped = MENU_TO_TECHNIQUE_KEYS[menuId];
    if (mapped) {
      collected.push(...mapped);
    } else if (TECHNIQUE_BY_KEY.has(menuId)) {
      collected.push(menuId);
    }
  };
  for (const item of evidences ?? []) {
    if (item.menuId) appendMenu(item.menuId);
  }
  for (const menuId of menus) {
    appendMenu(menuId);
  }
  return filterValidKeys(collected);
}
