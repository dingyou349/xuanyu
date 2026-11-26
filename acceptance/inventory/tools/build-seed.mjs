#!/usr/bin/env node
/**
 * Seed the v1 behavior inventories for bazi / qimen / liuyao.
 *
 * This is a *starting denominator*, not a claim of completeness.
 * Every item starts `unverified`; oracle cases and evidence are filled by the
 * Oracle recorder and differential harness. Adding a technique/option to the
 * original product requires adding an item here first.
 *
 * Run: node acceptance/inventory/tools/build-seed.mjs
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../..");
const OUT = path.join(ROOT, "acceptance/inventory/techniques");
const ORACLE = "Horosa Windows 3.11.x runtime snapshot (to be frozen)";
const OWNER = "TBD";

const SOURCE = {
  baziUi: "astrostudyui/src/components/cntradition/BaZi.js",
  baziInput: "astrostudyui/src/components/cntradition/CnTraditionInput.js",
  baziInfo: "astrostudyui/src/components/cntradition/BaZiAppInfoPanel.js",
  qimenUi: "astrostudyui/src/components/dunjia/DunJiaMain.js",
  qimenCalc: "astrostudyui/src/components/dunjia/DunJiaCalc.js",
  liuyaoUi: "astrostudyui/src/components/guazhan/GuaZhanMain.js",
  liuyaoFacade: "astrostudyui/src/components/gua/liuyaoFacade.js",
  liuyaoSchools: "astrostudyui/src/components/gua/liuyaoSchools.js",
  liuyaoYong: "astrostudyui/src/components/gua/liuyaoYongShen.js",
  liuyaoShenSha: "astrostudyui/src/components/gua/liuyaoShenSha.js",
};

function ref(file, line) {
  return line ? `${file}:${line}` : file;
}

function item({
  id,
  domain,
  technique,
  subTechnique = null,
  tab = null,
  aspect,
  description,
  sourceRef,
  uiRef = null,
  contractRef,
  precisionClass,
  notes = "",
}) {
  return {
    id,
    domain,
    technique,
    subTechnique,
    tab,
    aspect,
    description,
    sourceRef,
    uiRef,
    contractRef,
    precisionClass,
    status: "unverified",
    owner: OWNER,
    oracleCaseIds: [],
    evidence: [],
    notes,
  };
}

function slug(value) {
  return String(value)
    .replace(/([a-z0-9])([A-Z])/g, "$1_$2")
    .replace(/[^A-Za-z0-9]+/g, "_")
    .toUpperCase();
}

function enumGroup({ base, domain, technique, option, values, sourceRef, uiRef, contractRef, notes = "" }) {
  return values.map(([value, label]) =>
    item({
      id: `${base}.${slug(option)}.${value}`,
      domain,
      technique,
      aspect: "BRANCH",
      description: `${option} = ${label}`,
      sourceRef,
      uiRef,
      contractRef,
      precisionClass: "C0",
      notes: `option=${option}; value=${value}${notes ? `; ${notes}` : ""}`,
    }),
  );
}

function toggleGroup({ base, domain, technique, option, sourceRef, uiRef, contractRef, on = "开", off = "关", notes = "" }) {
  return enumGroup({
    base,
    domain,
    technique,
    option,
    values: [
      ["TRUE", on],
      ["FALSE", off],
    ],
    sourceRef,
    uiRef,
    contractRef,
    notes,
  });
}

function output({ id, domain, technique, aspect = "OUTPUT", description, sourceRef, contractRef, precisionClass, notes = "" }) {
  return item({ id, domain, technique, aspect, description, sourceRef, contractRef, precisionClass, notes });
}

function pack({ technique, displayName, sourceRoots, items }) {
  const ids = new Set();
  for (const it of items) {
    if (ids.has(it.id)) throw new Error(`duplicate inventory id: ${it.id}`);
    ids.add(it.id);
  }
  return {
    schemaVersion: 1,
    technique,
    displayName,
    oracleTarget: {
      product: "Horosa Windows",
      version: "3.11.x (freeze exact build before recording)",
      environment: ORACLE,
      oraclePackId: null,
    },
    generatedAt: new Date().toISOString(),
    generatedBy: "acceptance/inventory/tools/build-seed.mjs",
    sourceRoots,
    items,
  };
}

/* ───────────────────────────── BAZI ───────────────────────────── */

const baziItems = [];
const baziCtx = {
  base: "HB.DESTINY.BAZI.BRANCH",
  domain: "DESTINY",
  technique: "bazi",
  contractRef: "acceptance/contracts/bazi.contract.json",
};

baziItems.push(
  ...[
    ["DATE", "公历出生日期（含历法/年份域）", "C3", "inputs.date", ref(SOURCE.baziInput, 503)],
    ["TIME", "出生时间（时:分:秒）", "C3", "inputs.time", ref(SOURCE.baziInput, 503)],
    ["ZONE", "时区/历史时区偏移", "C3", "inputs.zone", ref(SOURCE.baziInput, 503)],
    ["LAT", "出生纬度（DMS/十进制、南半球、极地）", "C2", "inputs.lat", ref(SOURCE.baziInput, 503)],
    ["LON", "出生经度（DMS/十进制、±180）", "C2", "inputs.lon", ref(SOURCE.baziInput, 503)],
    ["GENDER", "性别（男/女/未知按男排）", "C0", "inputs.gender", ref(SOURCE.baziInput, 516)],
    ["TIME_ALG", "时间算法（真太阳时/平太阳时/直接时间/未实现档）", "C0", "inputs.timeAlg", ref(SOURCE.baziInput, 524)],
    ["PHASE_TYPE", "十二长生口径", "C0", "inputs.phaseType", ref(SOURCE.baziInput, 535)],
    ["GOD_KEY_POS", "神煞查法（年/日/年日）", "C0", "inputs.godKeyPos", ref(SOURCE.baziInput, 545)],
    ["ZI_HOUR_MODE", "晚子时四态（子初/子初时干今日/夜子时/子正）", "C0", "inputs.ziHourMode", ref(SOURCE.baziInput, 553)],
    ["MINGGONG_METHOD", "命宫起法（通行/子平数法）", "C0", "inputs.minggongMethod", ref(SOURCE.baziInput, 586)],
    ["FENYE_VERSION", "月律分野版本（通行/法诀）", "C0", "inputs.fenyeVersion", ref(SOURCE.baziInput, 593)],
    ["SOUTH_MONTH", "南半球月令（不对冲/对冲）", "C0", "inputs.southMonth", ref(SOURCE.baziInput, 600)],
    ["DAYUN_PRECISION", "起运精度（精确/整数）", "C0", "inputs.dayunPrecision", ref(SOURCE.baziInput, 607)],
    ["CANG_VERSION", "藏干版本（通行/分野加权）", "C0", "inputs.cangVersion", ref(SOURCE.baziInput, 614)],
    ["ZODIAC_BOUNDARY", "生肖归属（立春/正月初一）", "C0", "inputs.zodiacBoundary", ref(SOURCE.baziInput, 621)],
    ["CHART_STYLE", "盘面样式（简/细/古法）", "C0", "inputs.chartStyle", ref(SOURCE.baziUi, 873)],
    ["UI_MODE", "界面模式（现代/legacy）", "C0", "inputs.uiMode", ref(SOURCE.baziUi, 873)],
  ].map(([id, description, precisionClass, contractPath, sourceRef]) =>
    item({
      id: `HB.DESTINY.BAZI.INPUT.${id}`,
      domain: "DESTINY",
      technique: "bazi",
      aspect: "INPUT",
      description,
      sourceRef,
      contractRef: `${baziCtx.contractRef}#${contractPath}`,
      precisionClass,
    }),
  ),
);

baziItems.push(
  ...[
    ["NONGLI", "农历/节气/闰月/日界派生", "C0", "outputs.Result.bazi.nongli"],
    ["FOUR_COLUMNS", "四柱（年/月/日/时/胎/命/身）", "C3", "outputs.Result.bazi.fourColumns"],
    ["SHI_SHEN", "十神（天干/藏干）", "C0", "outputs.Result.bazi.fourColumns.shiShen"],
    ["SEASON", "五行季节力量", "C2", "outputs.Result.bazi.season"],
    ["TIAOHOU", "调候", "C0", "outputs.Result.bazi.tiaohou"],
    ["GONG12_GOD", "十二宫神", "C0", "outputs.Result.bazi.gong12God"],
    ["DIRECTION", "大运（起运/顺逆/岁数）", "C1", "outputs.Result.bazi.direction"],
    ["SMALL_DIRECTION", "小运", "C1", "outputs.Result.bazi.smallDirection"],
    ["DIRECT_TIME", "精确起运时间", "C3", "outputs.Result.bazi.directTime"],
    ["DIRECT_AGE", "精确起运年龄", "C2", "outputs.Result.bazi.directAge"],
    ["SHEN_SHA", "神煞（查法/分组/位置）", "C0", "outputs.Result.bazi.shensha"],
    ["PATTERNS", "格局判定", "C0", "outputs.Result.bazi.patterns"],
    ["YONG_SHEN", "用神/喜忌", "C0", "outputs.Result.bazi.yongShen"],
    ["LUCK_FLOW", "大运/流年/流月/流日联动", "C1", "outputs.Result.bazi.flow"],
    ["NAYIN", "纳音古法", "C3", "outputs.Result.bazi.nayin"],
    ["AI_SNAPSHOT", "AI 挂载快照文本/结构", "C3", "outputs.Result.bazi.snapshot"],
    ["PARAMS_ECHO", "请求参数回显", "C3", "outputs.Result.params"],
  ].map(([id, description, precisionClass, contractPath]) =>
    output({
      id: `HB.DESTINY.BAZI.OUTPUT.${id}`,
      domain: "DESTINY",
      technique: "bazi",
      description,
      sourceRef: ref(SOURCE.baziInfo, 87),
      contractRef: `${baziCtx.contractRef}#${contractPath}`,
      precisionClass,
    }),
  ),
);

baziItems.push(
  ...enumGroup({
    ...baziCtx,
    option: "school",
    values: [
      ["ZONGHE", "传统综合"],
      ["FUYI", "扶抑派"],
      ["GEJU", "格局派"],
      ["TIAOHOU", "调候派"],
      ["BINGYAO", "病药派"],
      ["TONGGUAN", "通关派"],
      ["MANGPAI", "盲派"],
      ["NAYIN", "纳音古法"],
    ],
    sourceRef: ref(SOURCE.baziInput, 631),
    uiRef: ref(SOURCE.baziInput, 632),
    contractRef: `${baziCtx.contractRef}#branches`,
  }),
  ...enumGroup({
    ...baziCtx,
    option: "ziHourMode",
    values: [
      ["ZICHU", "子初换日（23点即换日）"],
      ["ZICHU_TODAY", "子初换日·时干今日"],
      ["YEZI", "夜子时（日守今·时干次日）"],
      ["ZIZHENG", "子正换日（24点换日）"],
    ],
    sourceRef: ref(SOURCE.baziInput, 553),
    contractRef: `${baziCtx.contractRef}#branches`,
  }),
  ...enumGroup({
    ...baziCtx,
    option: "timeAlg",
    values: [
      ["REAL_SOLAR", "真太阳时"],
      ["MEAN_SOLAR", "平太阳时"],
      ["DIRECT", "直接时间"],
      ["SPRING_EQUINOX_UNIMPLEMENTED", "春分定卯时（未实现，禁用）"],
    ],
    sourceRef: ref(SOURCE.baziInput, 524),
    contractRef: `${baziCtx.contractRef}#branches`,
    notes: "disabled option must remain fail-closed",
  }),
  ...enumGroup({
    ...baziCtx,
    option: "phaseType",
    values: [
      ["FIRE_EARTH", "长生火土同（阴阳同序）"],
      ["WATER_EARTH", "长生水土同（阴阳同序）"],
      ["YANG_FORWARD_YIN_REVERSE", "长生阳顺阴逆"],
    ],
    sourceRef: ref(SOURCE.baziInput, 535),
    contractRef: `${baziCtx.contractRef}#branches`,
  }),
  ...enumGroup({
    ...baziCtx,
    option: "godKeyPos",
    values: [
      ["YEAR", "按年柱查"],
      ["DAY", "按日柱查"],
      ["YEAR_DAY", "年柱日柱都查"],
    ],
    sourceRef: ref(SOURCE.baziInput, 545),
    contractRef: `${baziCtx.contractRef}#branches`,
  }),
  ...enumGroup({
    ...baziCtx,
    option: "minggongMethod",
    values: [
      ["TONGXING", "通行版"],
      ["SHUFA", "子平数法"],
    ],
    sourceRef: ref(SOURCE.baziInput, 586),
    contractRef: `${baziCtx.contractRef}#branches`,
  }),
  ...enumGroup({
    ...baziCtx,
    option: "fenyeVersion",
    values: [
      ["COMMON", "通行版"],
      ["FAJUE", "法诀版"],
    ],
    sourceRef: ref(SOURCE.baziInput, 593),
    contractRef: `${baziCtx.contractRef}#branches`,
  }),
  ...enumGroup({
    ...baziCtx,
    option: "southMonth",
    values: [
      ["NONE", "不对冲"],
      ["CHONG", "对冲"],
    ],
    sourceRef: ref(SOURCE.baziInput, 600),
    contractRef: `${baziCtx.contractRef}#branches`,
  }),
  ...enumGroup({
    ...baziCtx,
    option: "dayunPrecision",
    values: [
      ["PRECISE", "精确（年月日时）"],
      ["INTEGER", "整数（取整岁）"],
    ],
    sourceRef: ref(SOURCE.baziInput, 607),
    contractRef: `${baziCtx.contractRef}#branches`,
  }),
  ...enumGroup({
    ...baziCtx,
    option: "cangVersion",
    values: [
      ["COMMON", "通行版"],
      ["FENYE", "分野加权"],
    ],
    sourceRef: ref(SOURCE.baziInput, 614),
    contractRef: `${baziCtx.contractRef}#branches`,
  }),
  ...enumGroup({
    ...baziCtx,
    option: "zodiacBoundary",
    values: [
      ["LICHUN", "立春"],
      ["LUNAR", "正月初一"],
    ],
    sourceRef: ref(SOURCE.baziInput, 621),
    contractRef: `${baziCtx.contractRef}#branches`,
  }),
  ...enumGroup({
    ...baziCtx,
    option: "chartStyle",
    values: [
      ["SIMPLE", "简盘"],
      ["FINE", "细盘"],
      ["ANCIENT", "古法盘"],
    ],
    sourceRef: ref(SOURCE.baziUi, 873),
    contractRef: `${baziCtx.contractRef}#branches`,
  }),
);

baziItems.push(
  ...[
    ["MISSING_DATE", "缺少日期/时间"],
    ["INVALID_DATE", "非法日期/时间"],
    ["OUT_OF_RANGE_YEAR", "年份超域（BC/9999+）"],
    ["UNSUPPORTED_TIME_ALG", "未实现时间算法（春分定卯时）"],
    ["TIMEGAN_ERROR", "时干计算错误（参考 Java 核心在 after23NewDay=1 + lateZiHourUseNextDay=0 时返回 timegan.error）"],
  ].map(([id, description]) =>
    item({
      id: `HB.DESTINY.BAZI.ERROR.${id}`,
      domain: "DESTINY",
      technique: "bazi",
      aspect: "ERROR",
      description,
      sourceRef: ref(SOURCE.baziUi, 1097),
      contractRef: `${baziCtx.contractRef}#errors`,
      precisionClass: "C6",
    }),
  ),
  ...[
    ["BAZI_OPT", "八字页面选项持久化（localStorage）"],
    ["CHART_STYLE", "盘面样式持久化"],
    ["GLOBAL_SETUP", "全局设置持久化"],
    ["AI_SNAPSHOT", "AI 快照写入/导出"],
    ["CHART_SAVE", "命盘保存/恢复"],
  ].map(([id, description]) =>
    item({
      id: `HB.DESTINY.BAZI.PERSISTENCE.${id}`,
      domain: "DESTINY",
      technique: "bazi",
      aspect: "PERSISTENCE",
      description,
      sourceRef: ref(SOURCE.baziUi, 859),
      contractRef: `${baziCtx.contractRef}#sideEffects`,
      precisionClass: "C3",
    }),
  ),
);

/* ───────────────────────────── QIMEN ───────────────────────────── */

const qimenItems = [];
const qCtx = {
  base: "HB.DIVINATION.QIMEN.BRANCH",
  domain: "DIVINATION",
  technique: "qimen",
  contractRef: "acceptance/contracts/qimen.contract.json",
};

qimenItems.push(
  ...[
    ["DATE", "公历/农历日期", "C3", "inputs.date", ref(SOURCE.qimenUi, 2490)],
    ["TIME", "起局时间", "C3", "inputs.time", ref(SOURCE.qimenUi, 2490)],
    ["ZONE", "时区", "C3", "inputs.zone", ref(SOURCE.qimenUi, 2490)],
    ["LAT", "纬度", "C2", "inputs.lat", ref(SOURCE.qimenUi, 2490)],
    ["LON", "经度", "C2", "inputs.lon", ref(SOURCE.qimenUi, 2490)],
    ["GENDER", "性别（男/女）", "C0", "inputs.gender", ref(SOURCE.qimenCalc, 13)],
    ["DATE_TYPE", "公历/农历", "C0", "inputs.dateType", ref(SOURCE.qimenCalc, 18)],
    ["LEAP_MONTH", "闰月", "C0", "inputs.leapMonth", ref(SOURCE.qimenCalc, 23)],
    ["PAIPAN_TYPE", "排盘体例（年/月/日/时/刻/金函）", "C0", "inputs.paiPanType", ref(SOURCE.qimenCalc, 40)],
    ["QIJU_METHOD", "起局法（置闰/拆补/茅山/无闰/阴盘）", "C0", "inputs.qijuMethod", ref(SOURCE.qimenCalc, 102)],
    ["SCHOOL", "盘式（转盘/飞盘/混合）", "C0", "inputs.school", ref(SOURCE.qimenCalc, 279)],
    ["ZHISHI", "值使/值符规则", "C0", "inputs.zhiShiType", ref(SOURCE.qimenCalc, 66)],
    ["YUEJIA_QIJU", "月家起局", "C0", "inputs.yueJiaQiJuType", ref(SOURCE.qimenCalc, 72)],
    ["YEAR_GZ", "年干支口径", "C0", "inputs.yearGanZhiType", ref(SOURCE.qimenCalc, 78)],
    ["MONTH_GZ", "月干支口径", "C0", "inputs.monthGanZhiType", ref(SOURCE.qimenCalc, 84)],
    ["DAY_GZ", "日干支口径", "C0", "inputs.dayGanZhiType", ref(SOURCE.qimenCalc, 89)],
    ["DAY_SWITCH", "日界（23点/24点换日）", "C0", "inputs.after23NewDay", ref(SOURCE.qimenCalc, 97)],
    ["TIME_ALG", "时间算法（真太阳时/直接时间）", "C0", "inputs.timeAlg", ref(SOURCE.qimenCalc, 307)],
    ["ZHIRUN_LEAP_DAYS", "置闰阈值", "C1", "inputs.zhirunLeapDays", ref(SOURCE.qimenCalc, 139)],
    ["GODS_PRESET", "八神预设", "C0", "inputs.godsPreset", ref(SOURCE.qimenCalc, 220)],
    ["JIGONG_MODE", "中宫寄宫", "C0", "inputs.jiGongMode", ref(SOURCE.qimenCalc, 237)],
    ["ANGAN_MODE", "暗干法", "C0", "inputs.anGanMode", ref(SOURCE.qimenCalc, 150)],
    ["SHIFT_ZHIFU", "移星换宫标记", "C0", "inputs.shiftZhiFuMode", ref(SOURCE.qimenCalc, 261)],
    ["KONG_MODE", "空亡（日空/时空）", "C0", "inputs.kongMode", ref(SOURCE.qimenCalc, 297)],
    ["MA_MODE", "驿马（日马/时马）", "C0", "inputs.yimaMode", ref(SOURCE.qimenCalc, 302)],
    ["YIXING", "移星宫数", "C1", "inputs.yiXing", ref(SOURCE.qimenCalc, 312)],
    ["JINHAN_MENPAI", "金函日家八门", "C0", "inputs.jinhanMenPai", ref(SOURCE.qimenCalc, 51)],
    ["KEJIA_FENDUN", "刻家分遁", "C0", "inputs.keJiaFenDun", ref(SOURCE.qimenCalc, 55)],
    ["DAYJIA_JU", "日家定局粒度", "C0", "inputs.dayJiaJu", ref(SOURCE.qimenCalc, 60)],
    ["CHART_CATEGORY", "命盘/事盘", "C0", "inputs.chartCategory", ref(SOURCE.qimenCalc, 324)],
    ["FENGJU", "封局（未封/已封）", "C0", "inputs.fengju", ref(SOURCE.qimenUi, 113)],
    ["FEI_XING_SHUN", "飞盘九星顺逆", "C0", "inputs.feiXingShun", ref(SOURCE.qimenUi, 193)],
    ["FEI_MEN_SHUN", "飞盘八门顺逆", "C0", "inputs.feiMenShun", ref(SOURCE.qimenUi, 194)],
    ["FEI_SHEN_SHUN", "飞盘九神顺逆", "C0", "inputs.feiShenShun", ref(SOURCE.qimenUi, 195)],
    ["FEI_MEN_ZHONG_CAN", "飞门中宫参", "C0", "inputs.feiMenZhongCan", ref(SOURCE.qimenUi, 196)],
    ["FEI_MEN_ZHONG_SHOW", "飞门中宫显", "C0", "inputs.feiMenZhongShow", ref(SOURCE.qimenUi, 197)],
    ["KONG_MARK_BOTH", "空亡双标", "C0", "inputs.kongMarkBoth", ref(SOURCE.qimenUi, 198)],
    ["SHOW_ALL_KONG", "显示全部空亡", "C0", "inputs.showAllKong", ref(SOURCE.qimenUi, 199)],
    ["KE_ZI_ZHENG_HUAN_SHI", "刻家子正换时", "C0", "inputs.keZiZhengHuanShi", ref(SOURCE.qimenUi, 200)],
    ["SHOW_AN_ZHI", "显示暗支", "C0", "inputs.showAnZhi", ref(SOURCE.qimenUi, 201)],
    ["FULL_NAME_TIPS", "全名提示", "C0", "inputs.fullNameTips", ref(SOURCE.qimenUi, 202)],
    ["SHOW_PATTERN_INTERPRETATION", "显示格局解读", "C0", "inputs.showPatternInterpretation", ref(SOURCE.qimenUi, 209)],
    ["ASK_TOPIC", "法奇门占问主题", "C0", "inputs.askTopic", ref(SOURCE.qimenUi, 392)],
  ].map(([id, description, precisionClass, contractPath, sourceRef]) =>
    item({
      id: `HB.DIVINATION.QIMEN.INPUT.${id}`,
      domain: "DIVINATION",
      technique: "qimen",
      aspect: "INPUT",
      description,
      sourceRef,
      contractRef: `${qCtx.contractRef}#${contractPath}`,
      precisionClass,
    }),
  ),
);

qimenItems.push(
  ...[
    ["SELECTED", "主盘 selected（17 个字段）", "C0", "outputs.Result.selected"],
    ["SECTIONS", "八宫 sections[0..7]", "C0", "outputs.Result.sections"],
    ["RAW", "原始盘面 raw", "C0", "outputs.Result.raw"],
    ["ALL_RAW", "全量盘面 allRaw", "C0", "outputs.Result.allRaw"],
    ["CAPABILITIES", "能力/支持项", "C0", "outputs.Result.capabilities"],
    ["META", "source/engine/mode/modeLabel/dateStr/timeStr", "C3", "outputs.Result.meta"],
    ["REAL_SUN_TIME", "真太阳时", "C3", "outputs.Result.realSunTime"],
    ["JIE_DELTA", "节气差", "C2", "outputs.Result.jiedelta"],
    ["SHENSHA", "神煞", "C0", "outputs.Result.shensha"],
    ["BAGONG", "八宫解读", "C3", "outputs.Result.bagong"],
    ["JIEHUA", "化解", "C3", "outputs.Result.jiehua"],
    ["YONGSHEN", "用神", "C0", "outputs.Result.yongshen"],
    ["AI_SNAPSHOT", "AI 挂载快照", "C3", "outputs.Result.snapshot"],
    ["PARAMS_ECHO", "请求参数回显", "C3", "outputs.Result.params"],
  ].map(([id, description, precisionClass, contractPath]) =>
    output({
      id: `HB.DIVINATION.QIMEN.OUTPUT.${id}`,
      domain: "DIVINATION",
      technique: "qimen",
      description,
      sourceRef: ref(SOURCE.qimenUi, 3124),
      contractRef: `${qCtx.contractRef}#${contractPath}`,
      precisionClass,
    }),
  ),
);

qimenItems.push(
  ...enumGroup({
    ...qCtx,
    option: "paiPanType",
    values: [
      ["YEAR", "年家奇门"],
      ["MONTH", "月家奇门"],
      ["DAY", "日家奇门"],
      ["HOUR", "时家奇门"],
      ["MINUTE", "刻家奇门"],
      ["JINHAN", "日家·古籍金函系"],
    ],
    sourceRef: ref(SOURCE.qimenCalc, 40),
    contractRef: `${qCtx.contractRef}#branches`,
  }),
  ...enumGroup({
    ...qCtx,
    option: "qijuMethod",
    values: [
      ["ZHIRUN", "置闰"],
      ["CHAIBU", "拆补"],
      ["MAOSHAN", "茅山"],
      ["WURUN", "无闰"],
      ["SHUZI", "阴盘（数字起局）"],
    ],
    sourceRef: ref(SOURCE.qimenCalc, 102),
    contractRef: `${qCtx.contractRef}#branches`,
  }),
  ...enumGroup({
    ...qCtx,
    option: "qijuMethodNonShi",
    values: [
      ["BENJIA", "本家默认"],
      ["SHUZI", "阴盘（数字起局）"],
    ],
    sourceRef: ref(SOURCE.qimenCalc, 113),
    contractRef: `${qCtx.contractRef}#branches`,
  }),
  ...enumGroup({
    ...qCtx,
    option: "school",
    values: [
      ["ZHUANPAN", "转盘（排宫）"],
      ["FEIPAN", "飞盘（飞宫）"],
      ["HUNHE", "飞转（混合）"],
    ],
    sourceRef: ref(SOURCE.qimenCalc, 279),
    contractRef: `${qCtx.contractRef}#branches`,
  }),
  ...enumGroup({
    ...qCtx,
    option: "zhiShiType",
    values: [
      ["TIANQIN_SIMEN", "天禽值符-死门"],
      ["TIANQIN_YINYANG", "天禽值符-阴阳遁"],
      ["TIANQIN_JIEQI", "天禽值符-节气"],
    ],
    sourceRef: ref(SOURCE.qimenCalc, 66),
    contractRef: `${qCtx.contractRef}#branches`,
  }),
  ...enumGroup({
    ...qCtx,
    option: "yueJiaQiJuType",
    values: [
      ["YEAR_FUTOU", "年符头"],
      ["YEAR_BRANCH", "年支"],
      ["MONTHLY", "逐月换局（一月一局）"],
    ],
    sourceRef: ref(SOURCE.qimenCalc, 72),
    contractRef: `${qCtx.contractRef}#branches`,
  }),
  ...enumGroup({
    ...qCtx,
    option: "yearGanZhiType",
    values: [
      ["LUNAR_NEW_YEAR", "年干支-正月初一"],
      ["LICHUN_DAY", "年干支-立春当天"],
      ["LICHUN_MOMENT", "年干支-立春交接"],
    ],
    sourceRef: ref(SOURCE.qimenCalc, 78),
    contractRef: `${qCtx.contractRef}#branches`,
  }),
  ...enumGroup({
    ...qCtx,
    option: "monthGanZhiType",
    values: [
      ["JIE_DAY", "月干支-节交接当天"],
      ["JIE_MOMENT", "月干支-节交接时刻"],
    ],
    sourceRef: ref(SOURCE.qimenCalc, 84),
    contractRef: `${qCtx.contractRef}#branches`,
  }),
  ...enumGroup({
    ...qCtx,
    option: "dayGanZhiType",
    values: [
      ["LATE_ZI_TODAY", "日干支-晚子时按当天"],
      ["LATE_ZI_TOMORROW", "日干支-晚子时按明天"],
    ],
    sourceRef: ref(SOURCE.qimenCalc, 89),
    contractRef: `${qCtx.contractRef}#branches`,
  }),
  ...enumGroup({
    ...qCtx,
    option: "after23NewDay",
    values: [
      ["23", "23点算第二天"],
      ["24", "24点算第二天"],
    ],
    sourceRef: ref(SOURCE.qimenCalc, 97),
    contractRef: `${qCtx.contractRef}#branches`,
  }),
  ...enumGroup({
    ...qCtx,
    option: "timeAlg",
    values: [
      ["REAL_SOLAR", "真太阳时"],
      ["DIRECT", "直接时间"],
    ],
    sourceRef: ref(SOURCE.qimenCalc, 307),
    contractRef: `${qCtx.contractRef}#branches`,
  }),
  ...enumGroup({
    ...qCtx,
    option: "zhirunLeapDays",
    values: [
      ["9", "超神满9天即闰（默认·主流）"],
      ["8", "超神满8天即闰（从宽）"],
      ["10", "超神满10天才闰（从严）"],
    ],
    sourceRef: ref(SOURCE.qimenCalc, 139),
    contractRef: `${qCtx.contractRef}#branches`,
  }),
  ...enumGroup({
    ...qCtx,
    option: "godsPreset",
    values: [
      ["BAIHU_XUANWU", "两遁恒白虎玄武（默认）"],
      ["SYSTEM", "按遁取神（阳勾陈朱雀·阴白虎玄武）"],
      ["GOUCHEN_ZHUQUE", "两遁恒勾陈朱雀"],
    ],
    sourceRef: ref(SOURCE.qimenCalc, 220),
    contractRef: `${qCtx.contractRef}#branches`,
  }),
  ...enumGroup({
    ...qCtx,
    option: "jiGongMode",
    values: [
      ["KUN", "恒寄坤二宫（默认）"],
      ["YANG_GEN_YIN_KUN", "阳遁寄艮·阴遁寄坤"],
      ["GEN", "恒寄艮八宫"],
      ["SIWEI", "按季寄四维（四立分界）"],
      ["BAJIE", "按八节寄八宫（一节三气）"],
    ],
    sourceRef: ref(SOURCE.qimenCalc, 237),
    contractRef: `${qCtx.contractRef}#branches`,
  }),
  ...enumGroup({
    ...qCtx,
    option: "anGanMode",
    values: [
      ["OFF", "不用暗干（默认）"],
      ["DIPAN", "八门对应地盘干"],
      ["ZHISHI_FEI", "时干加值使·飞布"],
      ["ZHISHI_ZHUAN", "时干加值使·转布"],
      ["MANPAN_FEI", "满盘旋转飞"],
    ],
    sourceRef: ref(SOURCE.qimenCalc, 150),
    contractRef: `${qCtx.contractRef}#branches`,
  }),
  ...enumGroup({
    ...qCtx,
    option: "shiftZhiFuMode",
    values: [
      ["FOLLOW", "随盘平移（默认）"],
      ["RECALC", "移后重定值符值使"],
    ],
    sourceRef: ref(SOURCE.qimenCalc, 261),
    contractRef: `${qCtx.contractRef}#branches`,
  }),
  ...enumGroup({
    ...qCtx,
    option: "kongMode",
    values: [
      ["DAY", "日空"],
      ["TIME", "时空"],
    ],
    sourceRef: ref(SOURCE.qimenCalc, 297),
    contractRef: `${qCtx.contractRef}#branches`,
  }),
  ...enumGroup({
    ...qCtx,
    option: "yimaMode",
    values: [
      ["DAY", "日马"],
      ["TIME", "时马"],
    ],
    sourceRef: ref(SOURCE.qimenCalc, 302),
    contractRef: `${qCtx.contractRef}#branches`,
  }),
  ...enumGroup({
    ...qCtx,
    option: "yiXing",
    values: [
      ["0", "原宫"],
      ["1", "顺转一宫"],
      ["2", "顺转二宫"],
      ["3", "顺转三宫"],
      ["4", "顺转四宫"],
      ["5", "顺转五宫"],
      ["6", "顺转六宫"],
      ["7", "顺转七宫"],
    ],
    sourceRef: ref(SOURCE.qimenCalc, 312),
    contractRef: `${qCtx.contractRef}#branches`,
  }),
  ...enumGroup({
    ...qCtx,
    option: "jinhanMenPai",
    values: [
      ["BOOK", "书表直录（默认）"],
      ["SHUN", "全顺变体（休门北起顺布）"],
    ],
    sourceRef: ref(SOURCE.qimenCalc, 51),
    contractRef: `${qCtx.contractRef}#branches`,
  }),
  ...enumGroup({
    ...qCtx,
    option: "keJiaFenDun",
    values: [
      ["ZIHOU", "子后阳·午后阴（默认）"],
      ["JIEQI", "按节气分遁（冬至后阳）"],
    ],
    sourceRef: ref(SOURCE.qimenCalc, 55),
    contractRef: `${qCtx.contractRef}#branches`,
  }),
  ...enumGroup({
    ...qCtx,
    option: "dayJiaJu",
    values: [
      ["YIYUAN", "六十日一局（默认）"],
      ["SHITIAN", "十日一局（逐旬换元）"],
      ["YITIAN", "一日一局（逐日推移）"],
    ],
    sourceRef: ref(SOURCE.qimenCalc, 60),
    contractRef: `${qCtx.contractRef}#branches`,
  }),
  ...enumGroup({
    ...qCtx,
    option: "chartCategory",
    values: [
      ["SHI", "事盘"],
      ["MING", "命盘"],
    ],
    sourceRef: ref(SOURCE.qimenCalc, 324),
    contractRef: `${qCtx.contractRef}#branches`,
  }),
  ...enumGroup({
    ...qCtx,
    option: "fengju",
    values: [
      ["0", "未封局"],
      ["1", "已封局"],
    ],
    sourceRef: ref(SOURCE.qimenUi, 113),
    contractRef: `${qCtx.contractRef}#branches`,
  }),
  ...toggleGroup({ ...qCtx, option: "feiXingShun", sourceRef: ref(SOURCE.qimenUi, 193), contractRef: `${qCtx.contractRef}#branches` }),
  ...toggleGroup({ ...qCtx, option: "feiMenShun", sourceRef: ref(SOURCE.qimenUi, 194), contractRef: `${qCtx.contractRef}#branches` }),
  ...toggleGroup({ ...qCtx, option: "feiShenShun", sourceRef: ref(SOURCE.qimenUi, 195), contractRef: `${qCtx.contractRef}#branches` }),
  ...toggleGroup({ ...qCtx, option: "feiMenZhongCan", sourceRef: ref(SOURCE.qimenUi, 196), contractRef: `${qCtx.contractRef}#branches` }),
  ...toggleGroup({ ...qCtx, option: "feiMenZhongShow", sourceRef: ref(SOURCE.qimenUi, 197), contractRef: `${qCtx.contractRef}#branches` }),
  ...toggleGroup({ ...qCtx, option: "kongMarkBoth", sourceRef: ref(SOURCE.qimenUi, 198), contractRef: `${qCtx.contractRef}#branches` }),
  ...toggleGroup({ ...qCtx, option: "showAllKong", sourceRef: ref(SOURCE.qimenUi, 199), contractRef: `${qCtx.contractRef}#branches` }),
  ...toggleGroup({ ...qCtx, option: "keZiZhengHuanShi", sourceRef: ref(SOURCE.qimenUi, 200), contractRef: `${qCtx.contractRef}#branches` }),
  ...toggleGroup({ ...qCtx, option: "showAnZhi", sourceRef: ref(SOURCE.qimenUi, 201), contractRef: `${qCtx.contractRef}#branches` }),
  ...toggleGroup({ ...qCtx, option: "fullNameTips", sourceRef: ref(SOURCE.qimenUi, 202), contractRef: `${qCtx.contractRef}#branches` }),
  ...toggleGroup({ ...qCtx, option: "showPatternInterpretation", sourceRef: ref(SOURCE.qimenUi, 209), contractRef: `${qCtx.contractRef}#branches` }),
  ...enumGroup({
    ...qCtx,
    option: "askTopic",
    values: [
      ["SHEXIN", "识破人心"],
      ["WEALTH", "财富"],
      ["CAREER", "事业"],
      ["ROMANCE", "婚恋"],
    ],
    sourceRef: ref(SOURCE.qimenUi, 392),
    contractRef: `${qCtx.contractRef}#branches`,
  }),
);

qimenItems.push(
  ...[
    ["MISSING_DATE", "缺少日期/时间/时区/经纬度"],
    ["INVALID_PAIPAN", "非法排盘体例/起局法"],
    ["UNSUPPORTED_QIJU_FOR_NONSHI", "非时家不支持特定起局法"],
    ["ENGINE_UNAVAILABLE", "Python 引擎不可用/返回异常"],
    ["INVALID_OPTION", "未实现选项/非法选项"],
  ].map(([id, description]) =>
    item({
      id: `HB.DIVINATION.QIMEN.ERROR.${id}`,
      domain: "DIVINATION",
      technique: "qimen",
      aspect: "ERROR",
      description,
      sourceRef: ref(SOURCE.qimenUi, 214),
      contractRef: `${qCtx.contractRef}#errors`,
      precisionClass: "C6",
    }),
  ),
  ...[
    ["PATTERN_INTERPRETATION", "格局解读显示持久化"],
    ["ASK_TOPIC", "法奇门占问主题持久化"],
    ["CASE_SAVE", "事盘保存/恢复"],
    ["CHART_SAVE", "命盘保存/恢复"],
    ["AI_SNAPSHOT", "AI 快照写入/导出"],
    ["CACHE", "kentang 结果缓存（L1/L2/L3）"],
  ].map(([id, description]) =>
    item({
      id: `HB.DIVINATION.QIMEN.PERSISTENCE.${id}`,
      domain: "DIVINATION",
      technique: "qimen",
      aspect: "PERSISTENCE",
      description,
      sourceRef: ref(SOURCE.qimenUi, 372),
      contractRef: `${qCtx.contractRef}#sideEffects`,
      precisionClass: "C3",
    }),
  ),
);

/* ───────────────────────────── LIUYAO ───────────────────────────── */

const liuyaoItems = [];
const lCtx = {
  base: "HB.DIVINATION.LIUYAO.BRANCH",
  domain: "DIVINATION",
  technique: "liuyao",
  contractRef: "acceptance/contracts/liuyao.contract.json",
};

liuyaoItems.push(
  ...[
    ["DATE", "起课日期", "C3", "inputs.date", ref(SOURCE.liuyaoUi, 471)],
    ["TIME", "起课时间", "C3", "inputs.time", ref(SOURCE.liuyaoUi, 471)],
    ["ZONE", "时区", "C3", "inputs.zone", ref(SOURCE.liuyaoUi, 471)],
    ["LAT", "纬度", "C2", "inputs.lat", ref(SOURCE.liuyaoUi, 471)],
    ["LON", "经度", "C2", "inputs.lon", ref(SOURCE.liuyaoUi, 471)],
    ["CAST_MODE", "起卦方式（时间/数字/自定义/随机）", "C0", "inputs.castMode", ref(SOURCE.liuyaoUi, 956)],
    ["NUMBER_VALUE", "数字起卦数值", "C1", "inputs.numberValue", ref(SOURCE.liuyaoUi, 1788)],
    ["HOUR_ZHI", "时辰起卦时支", "C0", "inputs.hourZhi", ref(SOURCE.liuyaoUi, 1768)],
    ["UP_TRIGRAM", "上卦", "C0", "inputs.upTrigram", ref(SOURCE.liuyaoUi, 956)],
    ["DOWN_TRIGRAM", "下卦", "C0", "inputs.downTrigram", ref(SOURCE.liuyaoUi, 956)],
    ["MOVING_LINE", "动爻位", "C1", "inputs.movingLine", ref(SOURCE.liuyaoUi, 1771)],
    ["COIN_FACES", "三钱字背", "C0", "inputs.coinFaces", ref(SOURCE.liuyaoUi, 1874)],
    ["YARROW_ROLLS", "大衍蓍草", "C1", "inputs.yarrowRolls", ref(SOURCE.liuyaoUi, 971)],
    ["LINES", "手动录入六爻", "C0", "inputs.lines", ref(SOURCE.liuyaoUi, 1771)],
    ["MOVING", "手动录入动爻", "C1", "inputs.moving", ref(SOURCE.liuyaoUi, 1771)],
    ["ASK_TYPE", "占测事项", "C0", "inputs.askType", ref(SOURCE.liuyaoYong, 24)],
    ["YONG_OVERRIDE", "手选用神", "C0", "inputs.yongOverride", ref(SOURCE.liuyaoUi, 1849)],
    ["SCHOOL", "六爻流派预设", "C0", "inputs.liuyaoSettings.school", ref(SOURCE.liuyaoSchools, 47)],
    ["BENMING", "本命年支", "C0", "inputs.liuyaoSettings.benming", ref(SOURCE.liuyaoUi, 1892)],
  ].map(([id, description, precisionClass, contractPath, sourceRef]) =>
    item({
      id: `HB.DIVINATION.LIUYAO.INPUT.${id}`,
      domain: "DIVINATION",
      technique: "liuyao",
      aspect: "INPUT",
      description,
      sourceRef,
      contractRef: `${lCtx.contractRef}#${contractPath}`,
      precisionClass,
    }),
  ),
);

liuyaoItems.push(
  ...[
    ["GUA", "本卦（名称/索引/爻值）", "C0", "outputs.analysis.gua"],
    ["PALACE_TYPE", "宫位/世应/游魂归魂", "C0", "outputs.analysis.palaceType"],
    ["GUA_XING", "卦形（本/变）", "C0", "outputs.analysis.guaXing"],
    ["HE_HUI", "三合六合会", "C0", "outputs.analysis.heHui"],
    ["YAOS", "逐爻（阴阳/纳甲/五行/六亲/六神/世应/旺衰）", "C0", "outputs.analysis.yaos"],
    ["GUA_SHEN", "卦身", "C0", "outputs.analysis.guaShen"],
    ["YONG_SHEN", "用神取用/多现取舍", "C0", "outputs.analysis.yongShen"],
    ["DONG_BIAN", "动变（回头生克/进退神/盲派作用）", "C0", "outputs.analysis.dongBian"],
    ["SHEN_SHA", "基础神煞", "C0", "outputs.analysis.shenSha"],
    ["LIU_SHEN", "六神", "C0", "outputs.analysis.liuShen"],
    ["FUSHEN_ALL", "伏神", "C0", "outputs.analysis.fushenAll"],
    ["RELATED", "关联卦（之/互/伏/综/错）", "C0", "outputs.analysis.related"],
    ["KONG", "旬空（日空/月空）", "C0", "outputs.analysis.kongPair"],
    ["ENV", "三层环境（年月日时/节令）", "C0", "outputs.analysis.env"],
    ["GANS", "逐爻纳甲天干", "C3", "outputs.analysis.gans"],
    ["RI_YUE", "日月引动", "C0", "outputs.analysis.riYue"],
    ["NAYIN_DAY", "日纳音", "C3", "outputs.analysis.nayinDay"],
    ["SHI_SHEN", "世身", "C0", "outputs.analysis.shiShen"],
    ["YUE_LIU_SHEN", "月建六神", "C0", "outputs.analysis.yueLiuShenAnn"],
    ["SHEN_SHA_EX", "扩展神煞", "C0", "outputs.analysis.shenShaEx"],
    ["DUAN_JUE", "断诀命中", "C0", "outputs.analysis.duanJue"],
    ["GUFA", "古法进阶", "C0", "outputs.analysis.gufa"],
    ["YINGQI", "应期", "C0", "outputs.analysis.yingqi"],
    ["SHI_YING_REL", "世应关系", "C0", "outputs.analysis.shiYingRel"],
    ["GUA_BIAN_DUAN", "卦变吉凶", "C0", "outputs.analysis.guaBianDuan"],
    ["DONG_TAI", "动态四态", "C0", "outputs.analysis.dongTai"],
    ["JIAN_YAO", "间爻", "C0", "outputs.analysis.jianYao"],
    ["TIANSHI", "天时占法（通行/古法）", "C0", "outputs.analysis.tianshi"],
    ["AI_SNAPSHOT", "AI 挂载快照", "C3", "outputs.analysis.snapshot"],
    ["PARAMS_ECHO", "请求参数回显", "C3", "outputs.params"],
  ].map(([id, description, precisionClass, contractPath]) =>
    output({
      id: `HB.DIVINATION.LIUYAO.OUTPUT.${id}`,
      domain: "DIVINATION",
      technique: "liuyao",
      description,
      sourceRef: ref(SOURCE.liuyaoFacade, 239),
      contractRef: `${lCtx.contractRef}#${contractPath}`,
      precisionClass,
    }),
  ),
);

liuyaoItems.push(
  ...enumGroup({
    ...lCtx,
    option: "castMode",
    values: [
      ["TIME", "时间卦"],
      ["NUMBER", "数字卦"],
      ["CUSTOM", "自定义"],
      ["RANDOM", "随机摇卦"],
    ],
    sourceRef: ref(SOURCE.liuyaoUi, 956),
    contractRef: `${lCtx.contractRef}#branches`,
  }),
  ...enumGroup({
    ...lCtx,
    option: "school",
    values: [
      ["DEFAULT", "通用（卜筮正宗口径）"],
      ["ZENGSHAN", "增删卜易（野鹤）"],
      ["YIYIN", "易隐"],
      ["XINPAI", "邵伟华新派"],
      ["MANGPAI", "盲派"],
      ["TIANJI", "断易天机（古法）"],
    ],
    sourceRef: ref(SOURCE.liuyaoSchools, 47),
    contractRef: `${lCtx.contractRef}#branches`,
  }),
  ...enumGroup({
    ...lCtx,
    option: "askType",
    values: [
      ["SELF", "自身/综合运势"],
      ["OPPONENT", "对方/敌方/合作方"],
      ["WEALTH", "求财/买卖/价格"],
      ["CAREER", "功名/官职/工作/考试"],
      ["MARRIAGE_M", "婚姻（男测）"],
      ["MARRIAGE_F", "婚姻（女测）"],
      ["ILLNESS", "疾病"],
      ["PARENTS", "父母/长辈/文书/房产"],
      ["CHILDREN", "子女/晚辈/下属"],
      ["DOCTOR", "求医/药物/僧道"],
      ["SIBLING", "兄弟/朋友/同辈/合伙"],
      ["THIEF", "盗贼/鬼祟/官非"],
      ["WEATHER_RAIN", "天气·雨/消息"],
      ["WEATHER_SUN", "天气·晴"],
      ["LOST", "失物/寻物"],
      ["TRAVEL", "出行/行人"],
      ["LAWSUIT", "官司/词讼"],
      ["HOME", "家宅/田土"],
      ["GUISHEN", "鬼神/怪异/梦寐"],
      ["STUDY", "学问/求师"],
      ["GUOCHAO", "国朝/时局"],
    ],
    sourceRef: ref(SOURCE.liuyaoYong, 24),
    contractRef: `${lCtx.contractRef}#branches`,
  }),
  ...enumGroup({
    ...lCtx,
    option: "yongOverride",
    values: [
      ["AUTO", "自动（跟占测事项）"],
      ["FUMU", "父母"],
      ["XIONGDI", "兄弟"],
      ["ZISUN", "子孙"],
      ["QICAI", "妻财"],
      ["GUANGUI", "官鬼"],
      ["SHI", "世"],
      ["YING", "应"],
    ],
    sourceRef: ref(SOURCE.liuyaoUi, 1849),
    contractRef: `${lCtx.contractRef}#branches`,
  }),
  ...enumGroup({
    ...lCtx,
    option: "tuChangsheng",
    values: [
      ["WATER", "水土同宫"],
      ["FIRE", "火土同宫"],
      ["OFF", "不标长生"],
    ],
    sourceRef: ref(SOURCE.liuyaoUi, 1855),
    contractRef: `${lCtx.contractRef}#branches`,
  }),
  ...enumGroup({
    ...lCtx,
    option: "bianyaoScope",
    values: [
      ["TRADITIONAL", "传统（回头本位）"],
      ["BLIND", "盲派（作用他爻）"],
    ],
    sourceRef: ref(SOURCE.liuyaoUi, 1856),
    contractRef: `${lCtx.contractRef}#branches`,
  }),
  ...enumGroup({
    ...lCtx,
    option: "fushen",
    values: [
      ["MISSING", "仅缺用神取"],
      ["ALL", "逐爻全标"],
    ],
    sourceRef: ref(SOURCE.liuyaoUi, 1857),
    contractRef: `${lCtx.contractRef}#branches`,
  }),
  ...enumGroup({
    ...lCtx,
    option: "yuepoMode",
    values: [
      ["IN_MONTH", "当月有效"],
      ["ALWAYS", "不论出月"],
    ],
    sourceRef: ref(SOURCE.liuyaoUi, 1858),
    contractRef: `${lCtx.contractRef}#branches`,
  }),
  ...enumGroup({
    ...lCtx,
    option: "shishen",
    values: [
      ["OFF", "不用"],
      ["STANDARD", "子午持世身居初"],
      ["LICHUNFENG", "亥子持世身居初"],
    ],
    sourceRef: ref(SOURCE.liuyaoUi, 1859),
    contractRef: `${lCtx.contractRef}#branches`,
  }),
  ...enumGroup({
    ...lCtx,
    option: "guirenFa",
    values: [
      ["STANDARD", "甲戊庚牛羊（庚丑未）"],
      ["GENG_MA_HU", "庚辛逢马虎（庚寅午）"],
    ],
    sourceRef: ref(SOURCE.liuyaoUi, 1860),
    contractRef: `${lCtx.contractRef}#branches`,
  }),
  ...enumGroup({
    ...lCtx,
    option: "jinTuiTu",
    values: [
      ["CHAIN", "丑辰未戌连环"],
      ["BREAK", "戌丑断开"],
    ],
    sourceRef: ref(SOURCE.liuyaoUi, 1867),
    contractRef: `${lCtx.contractRef}#branches`,
    notes: "UI disabled: structurally unreachable variants",
  }),
  ...enumGroup({
    ...lCtx,
    option: "changshengUse",
    values: [
      ["FULL12", "十二宫全用"],
      ["FOUR", "只取生旺墓绝"],
    ],
    sourceRef: ref(SOURCE.liuyaoUi, 1869),
    contractRef: `${lCtx.contractRef}#branches`,
  }),
  ...enumGroup({
    ...lCtx,
    option: "tianshiSchool",
    values: [
      ["FUMU", "通行（父母雨子孙晴）"],
      ["ANCIENT", "古法多套（五家分列）"],
    ],
    sourceRef: ref(SOURCE.liuyaoUi, 1870),
    contractRef: `${lCtx.contractRef}#branches`,
  }),
  ...enumGroup({
    ...lCtx,
    option: "changshengYinYang",
    values: [
      ["ZIPING", "分阴阳"],
      ["CLASSIC", "古法不分"],
    ],
    sourceRef: ref(SOURCE.liuyaoUi, 1871),
    contractRef: `${lCtx.contractRef}#branches`,
  }),
  ...enumGroup({
    ...lCtx,
    option: "coinFace",
    values: [
      ["STANDARD", "背为阳（火珠林系）"],
      ["ALT", "字为阳（卜筮正宗系）"],
    ],
    sourceRef: ref(SOURCE.liuyaoUi, 1872),
    contractRef: `${lCtx.contractRef}#branches`,
  }),
  ...enumGroup({
    ...lCtx,
    option: "randomAlgo",
    values: [
      ["COINS", "三钱（动爻各1/8）"],
      ["YARROW", "大衍蓍草（3/16·1/16）"],
    ],
    sourceRef: ref(SOURCE.liuyaoUi, 1874),
    contractRef: `${lCtx.contractRef}#branches`,
  }),
  ...enumGroup({
    ...lCtx,
    option: "defaultYaoState",
    values: [
      ["SHAOYANG", "少阳"],
      ["SHAOYIN", "少阴"],
    ],
    sourceRef: ref(SOURCE.liuyaoUi, 1875),
    contractRef: `${lCtx.contractRef}#branches`,
  }),
  ...enumGroup({
    ...lCtx,
    option: "biangua",
    values: [
      ["MOVING_ONLY", "仅装变爻"],
      ["FULL", "全装变卦"],
    ],
    sourceRef: ref(SOURCE.liuyaoUi, 1876),
    contractRef: `${lCtx.contractRef}#branches`,
  }),
  ...enumGroup({
    ...lCtx,
    option: "yearBoundary",
    values: [
      ["LICHUN", "立春换岁"],
      ["LUNAR", "正月初一"],
    ],
    sourceRef: ref(SOURCE.liuyaoUi, 1877),
    contractRef: `${lCtx.contractRef}#branches`,
  }),
  ...enumGroup({
    ...lCtx,
    option: "writeDir",
    values: [
      ["BOTTOM_UP", "上爻在上"],
      ["TOP_DOWN", "初爻在上"],
    ],
    sourceRef: ref(SOURCE.liuyaoUi, 1878),
    contractRef: `${lCtx.contractRef}#branches`,
  }),
  ...enumGroup({
    ...lCtx,
    option: "titleAlign",
    values: [
      ["CENTER", "居中"],
      ["RIGHT", "靠右"],
    ],
    sourceRef: ref(SOURCE.liuyaoUi, 1879),
    contractRef: `${lCtx.contractRef}#branches`,
  }),
  ...enumGroup({
    ...lCtx,
    option: "benming",
    values: [
      ["NONE", "不用"],
      ["ZI", "子"],
      ["CHOU", "丑"],
      ["YIN", "寅"],
      ["MAO", "卯"],
      ["CHEN", "辰"],
      ["SI", "巳"],
      ["WU", "午"],
      ["WEI", "未"],
      ["SHEN", "申"],
      ["YOU", "酉"],
      ["XU", "戌"],
      ["HAI", "亥"],
    ],
    sourceRef: ref(SOURCE.liuyaoUi, 1881),
    contractRef: `${lCtx.contractRef}#branches`,
  }),
  ...[
    ["GUASHEN", "卦身"],
    ["SIX_GODS", "六神"],
    ["YUQI", "余气"],
    ["DOCTRINE", "断诀"],
    ["YINGQI", "应期"],
    ["YUE_LIUSHEN", "月建六神"],
    ["GUFA", "古法进阶"],
    ["RANDOM_CONFIRM", "随机前确认"],
    ["WANGSHUAI_COL", "旺衰列"],
    ["SHOW_TIPS", "悬停提示"],
    ["BIANGUA_SIMPLIFY", "之卦简显"],
    ["YAO_HOTKEYS", "改爻快捷键"],
  ].flatMap(([option, label]) =>
    toggleGroup({
      ...lCtx,
      option,
      sourceRef: ref(SOURCE.liuyaoUi, 1885),
      contractRef: `${lCtx.contractRef}#branches`,
      on: `${label}开`,
      off: `${label}关`,
    }),
  ),
  ...enumGroup({
    ...lCtx,
    option: "relatedCards",
    values: [
      ["BIAN", "之卦"],
      ["HU", "互卦"],
      ["FU", "伏神"],
      ["ZONG", "综卦"],
      ["CUO", "错卦"],
    ],
    sourceRef: ref(SOURCE.liuyaoUi, 1902),
    contractRef: `${lCtx.contractRef}#branches`,
  }),
  ...enumGroup({
    ...lCtx,
    option: "shensha",
    values: [
      ["TIANYI", "天乙贵人"],
      ["LU", "禄神"],
      ["YANGREN", "羊刃"],
      ["YIMA", "驿马"],
      ["TAOHUA", "桃花"],
      ["JIANGXING", "将星"],
      ["HUAGAI", "华盖"],
      ["JIESHA", "劫煞"],
      ["WANGSHEN", "亡神"],
      ["WENCHANG", "文昌"],
    ],
    sourceRef: ref(SOURCE.liuyaoShenSha, 32),
    contractRef: `${lCtx.contractRef}#branches`,
  }),
  ...enumGroup({
    ...lCtx,
    option: "shenshaBase",
    values: [
      ["DAY", "以日干支起"],
      ["YEAR", "以年干支起"],
    ],
    sourceRef: ref(SOURCE.liuyaoUi, 1978),
    contractRef: `${lCtx.contractRef}#branches`,
  }),
);

liuyaoItems.push(
  ...[
    ["INVALID_LINES", "六爻爻值非法"],
    ["INVALID_MOVING", "动爻位非法"],
    ["INVALID_COIN_FACES", "三钱字背非法"],
    ["MISSING_TIME", "缺少真实起课时间"],
    ["NO_GUA", "无法成卦"],
  ].map(([id, description]) =>
    item({
      id: `HB.DIVINATION.LIUYAO.ERROR.${id}`,
      domain: "DIVINATION",
      technique: "liuyao",
      aspect: "ERROR",
      description,
      sourceRef: ref(SOURCE.liuyaoFacade, 45),
      contractRef: `${lCtx.contractRef}#errors`,
      precisionClass: "C6",
    }),
  ),
  ...[
    ["LIUYAO_SETTINGS", "断卦设置持久化"],
    ["PAGE_SETTINGS", "页面设置持久化（动爻取法）"],
    ["CASE_SAVE", "事盘保存/恢复"],
    ["AI_SNAPSHOT", "AI 快照写入/导出"],
    ["RANDOM_SEED", "随机起卦种子记录/重放"],
  ].map(([id, description]) =>
    item({
      id: `HB.DIVINATION.LIUYAO.PERSISTENCE.${id}`,
      domain: "DIVINATION",
      technique: "liuyao",
      aspect: "PERSISTENCE",
      description,
      sourceRef: ref(SOURCE.liuyaoUi, 395),
      contractRef: `${lCtx.contractRef}#sideEffects`,
      precisionClass: "C3",
    }),
  ),
);

/* ───────────────────────────── WRITE ───────────────────────────── */

const packs = [
  pack({
    technique: "bazi",
    displayName: "八字 / 四柱",
    sourceRoots: [SOURCE.baziUi, SOURCE.baziInput, SOURCE.baziInfo],
    items: baziItems,
  }),
  pack({
    technique: "qimen",
    displayName: "奇门遁甲",
    sourceRoots: [SOURCE.qimenUi, SOURCE.qimenCalc],
    items: qimenItems,
  }),
  pack({
    technique: "liuyao",
    displayName: "六爻纳甲",
    sourceRoots: [SOURCE.liuyaoUi, SOURCE.liuyaoFacade, SOURCE.liuyaoSchools, SOURCE.liuyaoYong, SOURCE.liuyaoShenSha],
    items: liuyaoItems,
  }),
];

fs.mkdirSync(OUT, { recursive: true });
for (const p of packs) {
  const file = path.join(OUT, `${p.technique}.json`);
  // Preserve recorded evidence when regenerating the seed. A re-run must never
  // silently drop oracleCaseIds/evidence/status collected by the recorder.
  if (fs.existsSync(file)) {
    try {
      const old = JSON.parse(fs.readFileSync(file, "utf8"));
      const oldById = new Map((old.items || []).map((it) => [it.id, it]));
      for (const it of p.items) {
        const prev = oldById.get(it.id);
        if (!prev) continue;
        for (const key of ["status", "owner", "oracleCaseIds", "evidence", "notes"]) {
          if (prev[key] !== undefined) it[key] = prev[key];
        }
      }
    } catch {
      // A corrupt inventory must not block regeneration; the validator will catch it.
    }
  }
  fs.writeFileSync(file, JSON.stringify(p, null, 2) + "\n", "utf8");
  const aspects = p.items.reduce((m, it) => ((m[it.aspect] = (m[it.aspect] || 0) + 1), m), {});
  console.log(`${p.technique}: ${p.items.length} items ${JSON.stringify(aspects)} -> ${path.relative(ROOT, file)}`);
}
