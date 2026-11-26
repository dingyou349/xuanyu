// 39 个排盘模块目录的 TS 移植（等价物：backend/src/main/java/com/horosa/mobile/ModuleCatalog.java）。
// /api/v1/modules 沿用 Java 的输出形状；起卦种子与默认起法跟随当前参考端。
import { apiErrors } from "../errors.js";

export const ENTROPY_SEED_PATTERN = /^[tT][rR]1-(?:[0-9a-fA-F]{2})+$/;

export interface ModuleChoice {
  readonly value: string | number;
  readonly label: string;
}

export interface ModuleField {
  readonly key: string;
  readonly label: string;
  readonly type: string;
  readonly required: boolean;
  readonly hidden?: boolean;
  readonly default?: unknown;
  readonly min?: number;
  readonly max?: number;
  readonly maxLength?: number;
  readonly choices?: readonly ModuleChoice[];
}

export interface PublicModule {
  readonly kind: string;
  readonly label: string;
  readonly group: string;
  readonly description: string;
  readonly coverage: string;
  readonly optionFields: readonly ModuleField[];
}

export interface CatalogModule {
  readonly metadata: PublicModule;
  readonly python: boolean;
  readonly path: string;
}

export interface CatalogModuleLike {
  readonly metadata: PublicModule;
  readonly python: boolean;
  readonly path: string;
}

function field(base: ModuleField): ModuleField { return base; }

function integer(key: string, label: string, value: number, min: number, max: number): ModuleField {
  return field({ key, label, type: "integer", required: false, default: value, min, max });
}

function integerChoices(key: string, label: string, value: number, labels: readonly string[]): ModuleField {
  const choices = labels.map((item, index) => ({ value: index, label: item }));
  return field({ key, label, type: "integer", required: false, default: value, min: 0, max: labels.length - 1, choices });
}

function select(key: string, label: string, value: string, choices: readonly string[]): ModuleField {
  const mapped = choices.map((item) => ({ value: item, label: item }));
  return field({ key, label, type: "select", required: false, default: value, choices: mapped });
}

function selectOptional(key: string, label: string, choices: readonly string[]): ModuleField {
  const mapped = choices.map((item) => ({ value: item, label: item }));
  return field({ key, label, type: "select", required: false, choices: mapped });
}

function selectLabels(key: string, label: string, value: string, pairs: readonly string[]): ModuleField {
  const choices: ModuleChoice[] = [];
  for (let index = 0; index + 1 < pairs.length; index += 2) {
    choices.push({ value: pairs[index] as string, label: pairs[index + 1] as string });
  }
  return field({ key, label, type: "select", required: false, default: value, choices });
}

function moment(key: string, label: string, type: string, required: boolean): ModuleField {
  const maxLength = type === "date" ? 12 : type === "time" ? 8 : 6;
  return field({ key, label, type, required, maxLength });
}

function coordinate(key: string, label: string, required: boolean, max: number): ModuleField {
  return field({ key, label, type: "number", required, min: -max, max });
}

function textField(key: string, label: string, required: boolean, value: string, maxLength: number): ModuleField {
  return field({ key, label, type: "text", required, default: value, maxLength });
}

function booleanField(key: string, label: string, value: boolean): ModuleField {
  return field({ key, label, type: "boolean", required: false, default: value });
}

function seed(label: string): ModuleField {
  return field({ key: "seed", label, type: "castSeed", required: false, min: 0, max: 2147483647 });
}

const BRANCHES: readonly string[] = ["子", "丑", "寅", "卯", "辰", "巳", "午", "未", "申", "酉", "戌", "亥"];

function branch(key: string, label: string, value: string | null): ModuleField {
  return value === null ? selectOptional(key, label, BRANCHES) : select(key, label, value, BRANCHES);
}

function module(
  kind: string, label: string, group: string, description: string,
  python: boolean, path: string, optionFields: readonly ModuleField[],
): CatalogModule {
  const coverage = kind === "liureng-gods" ? "partial-core" : "complete-core";
  return { metadata: { kind, label, group, description, coverage, optionFields }, python, path };
}

function target(location: boolean, planetary: boolean): ModuleField[] {
  const fields: ModuleField[] = [
    moment("targetDate", "目标日期", "date", true),
    moment("targetTime", "目标时间", "time", true),
  ];
  if (location) {
    fields.push(moment("targetZone", "目标时区（默认出生时区）", "zone", false));
    fields.push(coordinate("targetLatitude", "目标纬度（默认出生纬度）", false, 90));
    fields.push(coordinate("targetLongitude", "目标经度（默认出生经度）", false, 180));
  }
  if (planetary) {
    fields.push(selectLabels("arcSource", "弧来源", "Moon", [
      "Sun", "太阳", "Moon", "月亮", "Mercury", "水星", "Venus", "金星",
      "Mars", "火星", "Jupiter", "木星", "Saturn", "土星",
    ]));
  }
  return fields;
}

function secondPerson(): ModuleField[] {
  return [
    moment("secondDate", "第二人出生日期", "date", true),
    moment("secondTime", "第二人出生时间", "time", true),
    moment("secondZone", "第二人时区", "zone", true),
    coordinate("secondLatitude", "第二人纬度", true, 90),
    coordinate("secondLongitude", "第二人经度", true, 180),
    {
      key: "secondGender", label: "第二人性别", type: "select", required: true,
      choices: [{ value: "male", label: "男" }, { value: "female", label: "女" }],
    },
  ];
}

function indiaOptions(): ModuleField[] {
  const optional = (field: ModuleField): ModuleField => {
    const { default: _default, ...rest } = field;
    return { ...rest, hidden: true };
  };
  return [
    optional(integer("chartnum", "分盘", 1, 1, 300)), optional(integer("indiaHsys", "宫制", 0, 0, 12)),
    optional(textField("indiaAyanamsa", "岁差", false, "", 40)), optional(textField("indiaNodeType", "交点", false, "", 10)),
    optional(textField("dashaSystem", "大运体系", false, "", 40)), optional(textField("dashaSeed", "起运点", false, "", 40)),
    {key:"dashaYearLength",label:"年长",type:"number",required:false,min:360,max:366,hidden:true},
    optional(textField("dashaVariants", "流派", false, "", 4096)), optional(textField("vargaVariant", "分盘变体", false, "", 1024)),
    optional(textField("vargaSet", "分盘组", false, "", 100)), optional(textField("karakaScheme", "指示星", false, "", 40)),
    optional(textField("yuddhaCriterion", "行星战争", false, "", 40)), optional(textField("sthiraStart", "定座起点", false, "", 40)),
    optional(moment("transitDate", "过运日期", "date", false)), optional(booleanField("tripataki", "三旗图", false)),
    optional(integer("returnYear", "回归年", 2026, 1, 9999)),
  ];
}

const MODULES: readonly CatalogModule[] = [
  module("astrology", "占星星盘", "基础排盘", "出生星盘与行星位置", false, "/chart", []),
  module("bazi", "四柱八字", "基础排盘", "四柱、运势与完整核心数据", false, "/bazi/direct", []),
  module("ziwei", "紫微斗数", "基础排盘", "十二宫与星曜数据", false, "/ziwei/birth", []),
  module("qimen", "奇门遁甲", "传统术数", "局法、九宫与分栏数据", true, "/qimen/pan", [
    selectLabels("qimenMode", "起盘方式", "hour", [
      "hour", "时家奇门", "year", "年家奇门", "minute", "刻家奇门", "golden", "金函玉镜", "overall", "综合排盘",
    ]),
    selectLabels("qijuMethod", "定局法", "zhirun", ["zhirun", "置闰", "chaibu", "拆补", "maoshan", "茅山", "wurun", "无闰"]),
    select("school", "盘式", "转盘", ["转盘", "飞盘"]),
  ]),
  module("taiyi", "太乙", "传统术数", "宫位、主客、原始结果与分栏数据", true, "/taiyi/pan", [
    integerChoices("style", "计类", 3, ["年计", "月计", "日计", "时计", "分计", "太乙命法"]),
    integerChoices("tn", "积年法（命法不适用）", 0, ["太乙统宗", "太乙金镜", "太乙淘金歌", "太乙局"]),
  ]),
  module("jinkou", "金口诀", "传统术数", "四位、行表与盘面数据", true, "/jinkou/pan", [
    branch("difen", "地分", "子"), branch("yuejiang", "月将（可选）", null), branch("zhanshi", "占时（可选）", null),
  ]),
  module("wangji", "皇极经世", "传统术数", "卦象、历史与经典分栏", true, "/wangji/pan", []),
  module("wuzhao", "五兆", "传统术数", "位置、卦象与分栏数据", true, "/wuzhao/pan", [
    integer("number", "起数", 0, 0, 9),
  ]),
  module("taixuan", "太玄", "传统术数", "太玄结构与分栏数据", true, "/taixuan/pan", [seed("起筮种子（省略时按起课时间派生）")]),
  module("jingjue", "荆诀", "传统术数", "荆诀结构与分栏数据", true, "/jingjue/pan", [seed("起筮种子（省略时随机起课）")]),
  module("shenyishu", "神易数", "传统术数", "季节、出生与分栏数据", true, "/shenyishu/pan", []),
  module("shaozi", "邵子神数", "传统术数", "四柱、基础信息与分栏数据", true, "/shaozi/pan", []),
  module("tieban", "铁板神数", "传统术数", "四柱、铁板数据与分栏数据", true, "/tieban/pan", []),
  module("fendjing", "鬼谷分定经", "传统术数", "分定经结构与分栏数据", true, "/fendjing/pan", []),
  module("beiji", "北极神数", "传统术数", "北极神数分栏数据", true, "/beiji/pan", []),
  module("nanji", "南极神数", "传统术数", "南极神数分栏数据", true, "/nanji/pan", []),
  module("chunzi", "蠢子数", "传统术数", "蠢子数结构与分栏数据", true, "/chunzi/pan", []),
  module("xianqin", "万化仙禽", "传统术数", "宫位卡片、规则与分栏数据", true, "/xianqin/pan", []),
  module("qizhengkin", "七政四余", "传统术数", "星曜、宫位与分栏数据", true, "/qizhengkin/pan", []),
  module("geomancy", "地占", "传统术数", "占读与图形数据", true, "/geomancy/reading", [
    seed("起卦种子（未指定种子和起法时随机起卦）"), textField("question", "问题", false, "", 1000),
    selectOptional("castMethod", "起卦方式", ["manual", "time", "rng", "dice", "coins", "sand", "tablets", "numbers"]),
    field({ key: "castNumbers", label: "十六个正整数（实数起卦）", type: "text", required: false, maxLength: 512 }),
  ]),
  module("liureng-gods", "六壬神将基础", "传统术数", "仅神将基础；四课三传尚待前端算法迁移", false, "/liureng/gods", []),
  module("india", "印度占星", "占星技术", "星盘、印度占星分析与分盘", false, "/india/chart", indiaOptions()),
  module("germany", "德国占星", "占星技术", "中点、相位、虚星与宫位框架", false, "/germany/midpoint", []),
  module("analysis", "占星综合分析", "占星技术", "格局、尊贵、分布与主题主星", false, "/astroextra/analysis", []),
  module("harmonic", "谐波盘", "占星技术", "谐波位置与星盘", false, "/astroextra/harmonic", [
    integer("harmonic", "谐波数", 9, 1, 360),
  ]),
  module("draconic", "龙首盘", "占星技术", "龙首盘位置与星盘", false, "/astroextra/draconic", []),
  module("relocation", "重定位盘", "占星技术", "目标坐标下的重定位星盘", false, "/astroextra/relocation", [
    coordinate("relocationLatitude", "重定位纬度", true, 90), coordinate("relocationLongitude", "重定位经度", true, 180),
  ]),
  module("secondary", "次限与进展", "推运合盘", "进展方法与年龄天数", false, "/astroextra/progressions", target(false, false)),
  module("synastry", "比较盘", "推运合盘", "双人星盘与相位", false, "/modern/relative", secondPerson()),
  module("composite", "组合盘", "推运合盘", "双人组合星盘", false, "/modern/relative", secondPerson()),
  module("profection", "小限", "推运合盘", "小限星盘与阿拉伯点", false, "/predict/profection", target(true, false)),
  module("solararc", "太阳弧", "推运合盘", "本命与太阳弧星盘对照", false, "/predict/solararc", target(true, false)),
  module("solarreturn", "太阳返照", "推运合盘", "太阳返照盘与日期", false, "/predict/solarreturn", target(true, false)),
  module("lunarreturn", "月亮返照", "推运合盘", "月亮返照盘与日期", false, "/predict/lunarreturn", target(true, false)),
  module("planetaryarc", "行星弧", "推运合盘", "指定行星弧与本命对照", false, "/predict/planetaryarc", target(true, true)),
  module("zodiacalrelease", "黄道释放", "推运合盘", "黄道释放时间层级", false, "/predict/zr", [
    selectLabels("startSign", "起始星座", "Aries", [
      "Aries", "白羊座", "Taurus", "金牛座", "Gemini", "双子座", "Cancer", "巨蟹座", "Leo", "狮子座", "Virgo", "处女座",
      "Libra", "天秤座", "Scorpio", "天蝎座", "Sagittarius", "射手座", "Capricorn", "摩羯座", "Aquarius", "水瓶座",
      "Pisces", "双鱼座",
    ]),
    integer("stopLevelIdx", "停止层级", 1, 0, 3),
  ]),
  module("nongli", "农历与节气", "历法与空间", "农历、四柱、节气与太阳时", false, "/nongli/time", []),
  module("calendar", "月历", "历法与空间", "指定日期所在年月的日历网格", false, "/calendar/month", []),
  module("chart3d", "三维星图", "历法与空间", "天体与轨道的空间位置", false, "/chart3d/state", [
    selectLabels("center", "坐标中心", "geo", ["geo", "地心", "helio", "日心"]),
    booleanField("includeMoon", "包含月亮", true),
    integer("orbitSamples", "轨道采样数", 96, 24, 360),
  ]),
];

const BY_KIND = new Map<string, CatalogModule>(MODULES.map((entry) => [entry.metadata.kind, entry]));

export const MODULE_COUNT = MODULES.length;

export function directory(): readonly PublicModule[] { return MODULES.map((entry) => entry.metadata); }

export function findModule(kind: string): CatalogModule {
  const found = BY_KIND.get(kind);
  if (found === undefined) throw apiErrors.invalidInput();
  return found;
}

export function moduleKinds(): readonly string[] { return MODULES.map((entry) => entry.metadata.kind); }

export function modulePaths(): readonly string[] { return MODULES.map((entry) => entry.path); }

export function moduleForTest(kind: string): CatalogModule | undefined { return BY_KIND.get(kind); }
