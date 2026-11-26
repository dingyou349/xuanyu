#!/usr/bin/env node
/**
 * Build draft behavior contracts for bazi / qimen / liuyao.
 *
 * Branch groups are derived from the behavior inventory (`aspect === "BRANCH"`,
 * `notes` carries `option=...; value=...`), so a new option cannot exist in the
 * inventory without appearing here. Inputs/outputs/errors/side-effects are
 * authored below until the Oracle recorder can generate schemas from real
 * responses.
 *
 * Run: node acceptance/contracts/tools/build-contracts.mjs
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../..");
const INVENTORY = path.join(ROOT, "acceptance/inventory/techniques");
const OUT = path.join(ROOT, "acceptance/contracts");
const ORACLE = {
  product: "Horosa Windows",
  version: "3.11.x (freeze exact build before recording)",
  oraclePackId: null,
};

function slug(value) {
  return String(value)
    .replace(/([a-z0-9])([A-Z])/g, "$1_$2")
    .replace(/[^A-Za-z0-9]+/g, "_")
    .toUpperCase();
}

function readInventory(technique) {
  return JSON.parse(fs.readFileSync(path.join(INVENTORY, `${technique}.json`), "utf8"));
}

function branchGroupsFromInventory(inv) {
  const groups = new Map();
  for (const item of inv.items) {
    if (item.aspect !== "BRANCH") continue;
    const m = /option=([^;]+);\s*value=([^;]+)/.exec(item.notes || "");
    if (!m) continue;
    const option = m[1].trim();
    const value = m[2].trim();
    const key = option;
    if (!groups.has(key)) {
      groups.set(key, {
        id: `BR.${slug(inv.technique)}.${slug(option)}`,
        option,
        values: [],
        precision: "C0",
        oracleCases: [],
      });
    }
    const group = groups.get(key);
    if (!group.values.includes(value)) group.values.push(value);
  }
  return [...groups.values()];
}

const field = (type, precision, extra = {}) => ({ type, precision, ...extra });

const contracts = {
  bazi: {
    displayName: "八字 / 四柱",
    inputs: {
      date: field("string", "C3", { required: true, format: "YYYY-MM-DD", note: "公历日期；年份域需覆盖 BC/9999" }),
      time: field("string", "C3", { required: true, format: "HH:mm:ss" }),
      zone: field("string", "C3", { required: true, note: "±HH:MM 或 IANA；历史时区/DST 必须可表达" }),
      lat: field("string", "C2", { required: true, note: "DMS 或十进制；南半球/极地" }),
      lon: field("string", "C2", { required: true }),
      gender: field("enum", "C0", { values: ["male", "female", "unknown_male_default"], default: "male" }),
      timeAlg: field("enum", "C0", { values: ["real_solar", "mean_solar", "direct", "spring_equinox_unimplemented"], default: "real_solar", unsupported: ["spring_equinox_unimplemented"] }),
      phaseType: field("enum", "C0", { values: ["fire_earth", "water_earth", "yang_forward_yin_reverse"], default: "fire_earth" }),
      godKeyPos: field("enum", "C0", { values: ["year", "day", "year_day"], default: "year" }),
      after23NewDay: field("boolean", "C0", { default: true }),
      lateZiHourUseNextDay: field("boolean", "C0", { default: true }),
      minggongMethod: field("enum", "C0", { values: ["tongxing", "shufa"], default: "tongxing" }),
      fenyeVersion: field("enum", "C0", { values: ["common", "fajue"], default: "common" }),
      southMonth: field("enum", "C0", { values: ["none", "chong"], default: "none" }),
      dayunPrecision: field("enum", "C0", { values: ["precise", "integer"], default: "precise" }),
      cangVersion: field("enum", "C0", { values: ["common", "fenye"], default: "common" }),
      zodiacBoundary: field("enum", "C0", { values: ["lichun", "lunar"], default: "lichun" }),
      chartStyle: field("enum", "C0", { values: ["simple", "fine", "ancient"], default: "simple" }),
    },
    outputs: {
      Result: field("object", "C0", {
        required: ["bazi"],
        fields: {
          bazi: field("object", "C0", {
            required: ["nongli", "season", "fourColumns", "direction", "directTime", "directAge"],
            fields: {
              timeOffset: field("number", "C2"),
              timeOffsetJDN: field("number", "C2"),
              nongliMonth: field("number", "C1"),
              timezi: field("number", "C1"),
              ad: field("number", "C1"),
              adjustJieqi: field("boolean", "C0"),
              nongli: field("object", "C0"),
              season: field("object", "C2"),
              fourColumns: field("object", "C0"),
              tiaohou: field("array", "C0"),
              gong12God: field("object", "C0"),
              gender: field("string", "C3"),
              directTimeJdn: field("number", "C2"),
              directTime: field("string", "C3"),
              directAge: field("number", "C2"),
              direction: field("array", "C1"),
              smallDirection: field("array", "C1"),
            },
          }),
        },
      }),
    },
    errors: [
      { code: "INVALID_DATE", when: "date/time 无法解析", precision: "C6", oracleCases: [] },
      { code: "MISSING_DATE", when: "缺日期/时间", precision: "C6", oracleCases: [] },
      { code: "OUT_OF_RANGE_YEAR", when: "年份超域（BC/9999+）", precision: "C6", oracleCases: [] },
      { code: "UNSUPPORTED_TIME_ALG", when: "选择未实现时间算法", precision: "C6", oracleCases: [] },
      { code: "TIMEGAN_ERROR", when: "after23NewDay=1 且 lateZiHourUseNextDay=0 时，参考 Java 核心返回 timegan.error", precision: "C6", oracleCases: ["bazi-input-zihour-zichu-today"] },
    ],
    sideEffects: {
      storage: ["BaZiOptKey", "BAZI_CHART_STYLE_KEY", "globalSetup"],
      network: [],
      random: false,
      files: [],
      aiSnapshot: true,
    },
  },

  qimen: {
    displayName: "奇门遁甲",
    inputs: {
      date: field("string", "C3", { required: true }),
      time: field("string", "C3", { required: true }),
      zone: field("string", "C3", { required: true }),
      lat: field("string", "C2", { required: true }),
      lon: field("string", "C2", { required: true }),
      gender: field("enum", "C0", { values: ["male", "female"], default: "male" }),
      dateType: field("enum", "C0", { values: ["solar", "lunar"], default: "solar" }),
      leapMonth: field("boolean", "C0", { default: false }),
      paiPanType: field("enum", "C0", { values: ["year", "month", "day", "hour", "minute", "jinhan"], default: "hour" }),
      qijuMethod: field("enum", "C0", { values: ["zhirun", "chaibu", "maoshan", "wurun", "shuzi"], default: "zhirun" }),
      school: field("enum", "C0", { values: ["zhuanpan", "feipan", "hunhe"], default: "zhuanpan" }),
      zhiShiType: field("enum", "C0", { values: ["tianqin_simen", "tianqin_yinyang", "tianqin_jieqi"], default: "tianqin_simen" }),
      yueJiaQiJuType: field("enum", "C0", { values: ["year_futou", "year_branch", "monthly"], default: "year_futou" }),
      yearGanZhiType: field("enum", "C0", { values: ["lunar_new_year", "lichun_day", "lichun_moment"], default: "lichun_moment" }),
      monthGanZhiType: field("enum", "C0", { values: ["jie_day", "jie_moment"], default: "jie_day" }),
      dayGanZhiType: field("enum", "C0", { values: ["late_zi_today", "late_zi_tomorrow"], default: "late_zi_today" }),
      after23NewDay: field("boolean", "C0", { default: true }),
      timeAlg: field("enum", "C0", { values: ["real_solar", "direct"], default: "real_solar" }),
      zhirunLeapDays: field("enum", "C1", { values: [9, 8, 10], default: 9 }),
      godsPreset: field("enum", "C0", { values: ["baihu_xuanwu", "system", "gouchen_zhuque"], default: "baihu_xuanwu" }),
      jiGongMode: field("enum", "C0", { values: ["kun", "yang_gen_yin_kun", "gen", "siwei", "bajie"], default: "kun" }),
      anGanMode: field("enum", "C0", { values: ["off", "dipan", "zhishi_fei", "zhishi_zhuan", "manpan_fei"], default: "off" }),
      shiftZhiFuMode: field("enum", "C0", { values: ["follow", "recalc"], default: "follow" }),
      kongMode: field("enum", "C0", { values: ["day", "time"], default: "day" }),
      yimaMode: field("enum", "C0", { values: ["day", "time"], default: "day" }),
      yiXing: field("number", "C1", { min: 0, max: 7, default: 0 }),
      jinhanMenPai: field("enum", "C0", { values: ["book", "shun"], default: "book" }),
      keJiaFenDun: field("enum", "C0", { values: ["zihou", "jieqi"], default: "zihou" }),
      dayJiaJu: field("enum", "C0", { values: ["yiyuan", "shitian", "yitian"], default: "yiyuan" }),
      chartCategory: field("enum", "C0", { values: ["shi", "ming"], default: "shi" }),
      fengju: field("boolean", "C0", { default: false }),
      feiXingShun: field("boolean", "C0", { default: true }),
      feiMenShun: field("boolean", "C0", { default: true }),
      feiShenShun: field("boolean", "C0", { default: true }),
      feiMenZhongCan: field("boolean", "C0", { default: false }),
      feiMenZhongShow: field("boolean", "C0", { default: false }),
      kongMarkBoth: field("boolean", "C0", { default: false }),
      showAllKong: field("boolean", "C0", { default: false }),
      keZiZhengHuanShi: field("boolean", "C0", { default: false }),
      showAnZhi: field("boolean", "C0", { default: false }),
      fullNameTips: field("boolean", "C0", { default: false }),
      showPatternInterpretation: field("boolean", "C0", { default: false }),
      askTopic: field("enum", "C0", { values: ["shexin", "wealth", "career", "romance"], default: null }),
    },
    outputs: {
      Result: field("object", "C0", {
        required: ["selected", "sections", "raw", "allRaw"],
        fields: {
          source: field("string", "C3"),
          engine: field("string", "C3"),
          mode: field("string", "C3"),
          modeLabel: field("string", "C3"),
          dateStr: field("string", "C3"),
          timeStr: field("string", "C3"),
          realSunTime: field("string", "C3"),
          jiedelta: field("string", "C2"),
          qijuMethod: field("string", "C3"),
          option: field("number", "C1"),
          school: field("string", "C3"),
          selected: field("object", "C0", {
            required: ["排盤方式", "盤式", "干支", "旬首", "旬空", "局日", "排局", "節氣", "值符值使", "天乙", "天盤", "地盤", "門", "星", "神", "馬星", "長生運"],
          }),
          raw: field("object", "C0"),
          allRaw: field("object", "C0"),
          sections: field("object", "C0", { note: "0..7 八宫" }),
          capabilities: field("object", "C0"),
        },
      }),
    },
    errors: [
      { code: "MISSING_DATE", when: "缺日期/时间/时区/经纬度", precision: "C6", oracleCases: [] },
      { code: "INVALID_PAIPAN", when: "非法排盘体例/起局法", precision: "C6", oracleCases: [] },
      { code: "UNSUPPORTED_QIJU_FOR_NONSHI", when: "非时家不支持特定起局法", precision: "C6", oracleCases: [] },
      { code: "ENGINE_UNAVAILABLE", when: "Python 引擎不可用/返回异常", precision: "C6", oracleCases: [] },
      { code: "INVALID_OPTION", when: "未实现选项/非法选项", precision: "C6", oracleCases: [] },
    ],
    sideEffects: {
      storage: ["qimenShowPatternInterpretation", "qimenFaAskTopic"],
      network: ["kentang:/qimen/pan", "java-fallback:/qimen/pan"],
      random: false,
      files: [],
      aiSnapshot: true,
    },
  },

  liuyao: {
    displayName: "六爻纳甲",
    inputs: {
      date: field("string", "C3", { required: true }),
      time: field("string", "C3", { required: true }),
      zone: field("string", "C3", { required: true }),
      lat: field("string", "C2", { required: false }),
      lon: field("string", "C2", { required: false }),
      castMode: field("enum", "C0", { values: ["time", "number", "custom", "random"], default: "time" }),
      numberValue: field("number|string", "C1", { required: false }),
      hourZhi: field("string", "C0", { required: false }),
      upTrigram: field("number", "C0", { required: false, min: 1, max: 8 }),
      downTrigram: field("number", "C0", { required: false, min: 1, max: 8 }),
      movingLine: field("number", "C1", { required: false, min: 1, max: 6 }),
      coinFaces: field("string|array", "C0", { required: false }),
      yarrowRolls: field("string|array", "C1", { required: false }),
      lines: field("string|array", "C0", { required: false }),
      moving: field("string|array", "C1", { required: false }),
      askType: field("enum", "C0", { values: ["self", "opponent", "wealth", "career", "marriage_m", "marriage_f", "illness", "parents", "children", "doctor", "sibling", "thief", "weather_rain", "weather_sun", "lost", "travel", "lawsuit", "home", "guishen", "study", "guochao"], default: "self" }),
      yongOverride: field("enum", "C0", { values: ["", "父母", "兄弟", "子孙", "妻财", "官鬼", "世", "应"], default: "" }),
      liuyaoSettings: field("object", "C0", { required: false, note: "原版 liuyaoSettings 全键" }),
      nongli: field("object", "C0", { required: false, note: "已校正农历（可选）" }),
    },
    outputs: {
      ok: field("boolean", "C0"),
      error: field("string", "C6", { required: false }),
      engine: field("string", "C3"),
      cast: field("object", "C0", { required: false, fields: { mode: field("string", "C3"), lines: field("array", "C0"), moving: field("array", "C1"), guaIndex: field("number", "C1"), guaName: field("string", "C3") } }),
      nongli: field("object", "C0", { required: false }),
      context: field("object", "C0", { required: false }),
      analysis: field("object", "C0", { required: false, fields: {
        settings: field("object", "C0"),
        gua: field("object", "C0"),
        palaceType: field("object", "C0"),
        guaXing: field("object", "C0"),
        heHui: field("array", "C0"),
        yaos: field("array", "C0"),
        guaShen: field("object", "C0"),
        yongShen: field("object", "C0"),
        dongBian: field("object", "C0"),
        shenSha: field("object", "C0"),
        liuShen: field("array", "C0"),
        fushenAll: field("array", "C0"),
        related: field("object", "C0"),
        kongPair: field("string", "C0"),
        monthKong: field("string", "C0"),
        env: field("object", "C0"),
        gans: field("array", "C3"),
        riYue: field("object", "C0"),
        nayinDay: field("string", "C3"),
        shiShen: field("object", "C0"),
        yueLiuShenAnn: field("object", "C0"),
        shenShaEx: field("object", "C0"),
        duanJue: field("object", "C0"),
        gufa: field("object", "C0"),
        yingqi: field("object", "C0"),
        shiYingRel: field("object", "C0"),
        guaBianDuan: field("object", "C0"),
        dongTai: field("object", "C0"),
        jianYao: field("array", "C0"),
        tianshi: field("object", "C0"),
      } }),
    },
    errors: [
      { code: "INVALID_LINES", when: "六爻爻值非法", precision: "C6", oracleCases: [] },
      { code: "INVALID_MOVING", when: "动爻位非法", precision: "C6", oracleCases: [] },
      { code: "INVALID_COIN_FACES", when: "三钱字背非法", precision: "C6", oracleCases: [] },
      { code: "MISSING_TIME", when: "缺少真实起课时间", precision: "C6", oracleCases: [] },
      { code: "NO_GUA", when: "无法成卦", precision: "C6", oracleCases: [] },
    ],
    sideEffects: {
      storage: ["liuyaoSettings", "guazhanPageSettings"],
      network: [],
      random: true,
      randomAlgo: ["coins", "yarrow"],
      files: [],
      aiSnapshot: true,
    },
  },
};

for (const [technique, contract] of Object.entries(contracts)) {
  const inv = readInventory(technique);
  const branches = branchGroupsFromInventory(inv);
  const doc = {
    contractVersion: 1,
    technique,
    displayName: contract.displayName,
    status: "draft",
    generatedBy: "acceptance/contracts/tools/build-contracts.mjs",
    oracleTarget: ORACLE,
    inputs: contract.inputs,
    outputs: contract.outputs,
    branches,
    errors: contract.errors,
    sideEffects: contract.sideEffects,
  };
  const file = path.join(OUT, `${technique}.contract.json`);
  fs.writeFileSync(file, JSON.stringify(doc, null, 2) + "\n", "utf8");
  const values = branches.reduce((n, g) => n + g.values.length, 0);
  console.log(`${technique}: inputs=${Object.keys(contract.inputs).length} outputs=${Object.keys(contract.outputs).length} branchGroups=${branches.length} values=${values} -> ${path.relative(ROOT, file)}`);
}
