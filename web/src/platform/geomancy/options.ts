import type { OptionField } from "../../types";

// These options are edited on the result page, not the initial birth form.
// Keep this whitelist aligned with GEOMANCY_FIELDS in horosa-contract.
export const GEOMANCY_CONTRACT_FIELDS: OptionField[] = [
  ["tradition", "流派", "text"], ["questionType", "问题类型", "text"],
  ["quesitedHouse", "所问宫", "integer"], ["turnTo", "转宫", "integer"], ["markStyle", "记号样式", "text"],
  ["direction", "书写方向", "text"], ["houseProjection", "落星法", "text"],
  ["wrapHouses", "宫位成环", "boolean"], ["reconciler", "调和者", "boolean"],
  ["reconcilerMode", "调和者取法", "text"], ["haltEnabled", "首母中止", "boolean"],
  ["compoundMode", "合成同伴判法", "text"], ["numberSystem", "图数体系", "text"],
  ["houseSystem", "宫制", "text"], ["ascSource", "上升取法", "text"],
  ["namesSystem", "名表体系", "text"], ["parityScope", "点数取样", "text"],
  ["housePlacement", "图形入宫", "text"], ["zodiacSystem", "黄道体系", "text"],
  ["readingScope", "读取范围", "text"], ["castNumbers", "报数", "text"], ["castMethod", "起卦法", "text"],
  ["planetaryChart", "另起行星地占盘", "boolean"], ["planetaryChartZodiac", "星座对应表", "text"],
  ["planetaryChartNodes", "交点", "boolean"], ["planetaryChartExtras", "月孛三王星", "boolean"],
].map(([key, label, type]) => ({ key, label, type: type as OptionField["type"], required: false, hidden: true }));

export type GeomancyChoice = { value: string; label: string; shortLabel?: string; disabled?: boolean };
export type GeomancyGranularField = {
  key: string; backendKey: string; label: string; boolean?: boolean; options: GeomancyChoice[];
};
const choices = (...pairs: [string, string, string?][]): GeomancyChoice[] => pairs.map(([value, label, shortLabel]) => ({ value, label, shortLabel }));

// Only traditions with a validated calculation and replay are selectable.
export const GEOMANCY_TRADITIONS = choices(
  ["european_classical", "古典定局派", "古典"], ["european_planetary", "行星共鸣派", "共鸣"],
  ["european_modern", "现代综合派（判读同古典）", "现代"], ["arabic_raml", "阿拉伯沙占派", "沙占"],
  ["india_ramal", "印度骰占派", "骰占"], ["greek", "希腊传本", "希腊"],
  ["sikidy", "异或表盘（Sikidy）", "异或"],
  ["hakata", "四片盘（Hakata）", "四片盘"],
  ["ifa", "西非同族结构对照（Ifá）", "结构对照"],
);
export const GEOMANCY_QUESTION_TYPES = choices(
  ["life", "生命与命运", "命运"], ["health", "健康与疾病", "健康"], ["wealth", "财富与资源", "财富"],
  ["marriage", "婚姻与感情", "婚姻"], ["career", "事业与名誉", "事业"], ["children", "子女与生育", "子女"],
  ["journey", "旅行与迁移", "旅行"], ["religion", "宗教与灵性", "宗教"], ["enemy", "敌人与诉讼", "诉讼"],
  ["death", "死亡与遗产", "遗产"], ["custom", "自订问题", "自订"],
);
// Mirrors the reference engine's question_house defaults.
export const GEOMANCY_QUESTION_HOUSES: Record<string, number> = {
  life: 1, health: 6, wealth: 2, marriage: 7, career: 10, children: 5,
  journey: 9, religion: 9, enemy: 7, death: 8, custom: 1,
};
export const GEOMANCY_SCOPES = choices(["L0", "L0 仅判官", "L0"], ["L1", "L1 三图（证·判）", "L1"], ["L2", "L2 盾牌全局", "L2"], ["L3", "L3 十二宫", "L3"], ["L4", "L4 占星定局", "L4"]);
export const GEOMANCY_ZODIACS = choices(["classical", "古典"], ["planetary", "行星"], ["planetary_alt", "行星替代"]);

export const GEOMANCY_GRANULAR: GeomancyGranularField[] = [
  { key: "direction", backendKey: "direction", label: "书写方向", options: choices(["LTR", "自左向右", "左起"], ["RTL", "自右向左", "右起"]) },
  { key: "markStyle", backendKey: "mark_style", label: "记号样式", options: choices(["dots", "点阵（单点／双点）", "点阵"], ["lines", "线形（单线／双线）", "线形"], ["bindu", "点线（点／横）", "点线"], ["tablets", "片（开／合）", "片"]) },
  { key: "parityScope", backendKey: "parity_scope", label: "点数取样", options: choices(["shield16", "全盘（十六图）", "全盘"], ["mothers", "四母"], ["houses12", "十二宫（结构恒偶）", "十二宫"]) },
  { key: "housePlacement", backendKey: "house_placement", label: "图形入宫", options: choices(["sequential", "顺铺"], ["angular", "四正入宫"], ["golden_dawn", "近世学派置换"]) },
  { key: "houseProjection", backendKey: "house_projection", label: "落星法", options: choices(["sequential", "不落星", "不落"], ["astro_from_chart", "占星定局甲", "定局甲"], ["astro_bytwelves", "占星定局乙", "定局乙"], ["real_ephemeris", "真实星历（按所选时地落宫）", "真星历"]) },
  { key: "wrapHouses", backendKey: "wrap_houses", label: "宫位成环", boolean: true, options: choices(["false", "不环"], ["true", "成环"]) },
  { key: "reconciler", backendKey: "reconciler", label: "调和者", boolean: true, options: choices(["true", "取"], ["false", "不取"]) },
  { key: "reconcilerMode", backendKey: "reconciler_mode", label: "调和者取法", options: choices(["judge_first_mother", "判官与首母之和", "⊕首母"], ["judge_querent_significator", "判官与问者指示星之和", "⊕问者"]) },
  { key: "haltEnabled", backendKey: "halt_enabled", label: "首母中止", boolean: true, options: choices(["true", "启用"], ["false", "不启用"]) },
  { key: "compoundMode", backendKey: "compound_mode", label: "合成同伴判法", options: choices(["inverse", "取反"], ["reverse", "逆转"]) },
  { key: "numberSystem", backendKey: "number_system", label: "图数体系", options: choices(["points", "点数"], ["planetary", "行星序"], ["abjad", "字母数值"]) },
  { key: "ascSource", backendKey: "asc_source", label: "上升取法", options: choices(["h1_figure", "取第一宫之图", "一宫"], ["fresh_points", "另起四行点", "四点"], ["judge_figure", "取法官之图", "法官"], ["real_chart", "据所选时地起真实上升", "真时地"]) },
  { key: "houseSystem", backendKey: "house_system", label: "宫制", options: choices(["whole_sign", "整宫制", "整宫"], ["quadrant", "象限制（无真实上升时退化为整宫）", "象限"]) },
  { key: "namesSystem", backendKey: "names_system", label: "名表体系", options: choices(["latin", "拉丁名"], ["arabic", "阿拉伯名"], ["greek", "希腊名"], ["hebrew", "希伯来名"], ["yoruba", "约鲁巴名"]) },
];
