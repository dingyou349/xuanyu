// 三式合一（san-shi-united）· vendored 切片生成器 + 原版金标生成器。
//
// 产出（两件事）：
//   1. web/src/platform/sanshi/*.js —— 原版「三式合一」及其缺失依赖链的**逐字切片**：
//      · components/sanshi/SanShiUnitedMain.js   行区间→ sanshiUnitedCore.js（纯逻辑区，组件类不取）
//      · components/sanshi/sanshiSnapshotSections.js 整文件逐字节复制
//      · components/sanshi/SanShiZiWeiSihua.js     区间→ sanShiZiWeiSihuaSlice.js（AI 快照纯函数）
//      · components/lrzhan/LiuRengMain.js          区间→ liuRengSnapshotSlice.js（六壬断卦层快照 + 换将/起课/涉害）
//      · components/taiyi/TaiYiCalc.js             区间→ taiyiSnapshotSlice.js（太乙动态派生段文本）
//      · components/ziwei/ZiWeiHelper.js           区间→ ziWeiHelperSlice.js（getLayerSihua）
//      · constants/ZWConst.js                      区间→ zwConstSihuaSlice.js（四化表/流派）
//      · components/ziwei/ziweiSchools.js          整文件逐字节复制（四化单一真值源）
//      · components/astro/AstroHelper.js           区间→ astroHelper.js（splitDegree）
//      · utils/planetHouseInfo.js                  整文件逐字节复制
//      · components/sanshi/core/TaiYiCore.js       整文件复制（导入归一化到移动端 taiyi 随包）
//      切片正文与原版区间**逐字节一致**（生成期断言 + 落盘 sha256 记录；校验见
//      web/tests/sanshi-original-source-parity.test.ts）。import 前置声明在正文之前（头内），
//      指向移动端既有金标验收模块（奇门 DunJiaCalc / 六壬 liurenReference+LR* 文档 / 太乙 core /
//      astroClassical 常量），只读复用、不改不复制。
//   2. web/tests/fixtures/sanshi-original-source-oracle.json —— 用**切片正文**经 esbuild 独立执行
//      产出的三式起局与合参金标（≥300 例：多时刻/地点/问题/流派开关/边界）。
//
// 运行：node scripts/generate-sanshi-oracle.cjs
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const Module = require("module");
const esbuild = require("../web/node_modules/esbuild");
const { Solar } = require("../web/node_modules/lunar-javascript");

const workspace = path.join(
  process.env.USERPROFILE, "Desktop", "Horosa",
  "Horosa-Web-App-comprehensively-improved-Windows", "local", "workspace",
  "Horosa-Web-55c75c5b088252fbd718afeffa6d5bcb59254a0c", "astrostudyui", "src",
);
const outDir = path.join(__dirname, "..", "web", "src", "platform", "sanshi");
const fixturePath = path.join(__dirname, "..", "web", "tests", "fixtures", "sanshi-original-source-oracle.json");
const mobileWeb = path.join(__dirname, "..", "web");

const sha = (value) => crypto.createHash("sha256").update(value).digest("hex");
const readRaw = (file) => fs.readFileSync(file, "utf8");
const originalSha = (rel) => sha(readRaw(path.join(workspace, rel)));

const HEADER_BEGIN = "/* [vendored-sanshi]";
const BODY_MARK = "// ── vendored-body-begin ──\r\n";

// ───────────────────────── 区间抽取 ─────────────────────────
function sliceRegion(text, opts) {
  const lines = text.split("\n");
  const start = lines.findIndex((l) => l.includes(opts.start));
  if (start < 0) throw new Error(`区间起点未找到: ${opts.start}`);
  let end = -1;
  if (opts.endBrace) {
    for (let i = start + 1; i < lines.length; i += 1) {
      if (lines[i].replace(/\r$/, "") === "}") { end = i; break; }
    }
  } else if (opts.endIncludes) {
    end = lines.findIndex((l, i) => i > start && l.includes(opts.endIncludes)) - 1;
  } else if (opts.endLine) {
    end = lines.findIndex((l, i) => i > start && l.replace(/\r$/, "") === opts.endLine);
  }
  if (end < 0) throw new Error(`区间终点未找到: ${opts.start}`);
  while (end > start && lines[end].replace(/\r$/, "") === "") end -= 1;
  return { text: lines.slice(start, end + 1).join("\n"), startLine: start + 1, endLine: end + 1 };
}

// ───────────────────────── vendored 文件声明 ─────────────────────────
// imports: 正文之前（头内）的 import 前置；regions: 区间列表（undefined = 整文件逐字节复制）。
const SANSHI_MAIN = "components/sanshi/SanShiUnitedMain.js";
const VENDORED = [
  {
    dest: "sanshiSnapshotSections.js",
    source: "components/sanshi/sanshiSnapshotSections.js",
    imports: [],
    whole: true,
  },
  {
    dest: "sanshiUnitedCore.js",
    source: SANSHI_MAIN,
    imports: [
      "import {",
      "\tparseSnapshotSections,",
      "\tSANSHI_TAIYI_SECTION_TITLES,",
      "\tSANSHI_QIMEN_EXTRA_SECTIONS,",
      "\tSANSHI_LIURENG_DUANGUA_SECTIONS,",
      "} from './sanshiSnapshotSections.js';",
      "import * as AstroConst from '../../renderers/astroClassical/astroConst.js';",
      "import * as AstroText from '../../renderers/astroClassical/astroText.js';",
      "import { buildMeaningTipByCategory } from '../../renderers/astroClassical/astroMeaningData.js';",
      "import { splitDegree } from './astroHelper.js';",
      "import * as LRConst from '../liureng/LRConst.js';",
      "import ChuangChart from '../liureng/ChuangChart.js';",
      "import { sanChuanRelationSnapshotLines } from '../liureng/LRSanChuanRelationMini.jsx';",
      "import {",
      "\tbuildReferenceDocumentText,",
      "\tbuildOverviewReferenceText,",
      "\tXIAO_JU_REFERENCE_TAB_KEYS,",
      "} from '../liureng/liurenReference.js';",
      "import { getYueJiangByMethod, buildLiuRengSnapshotText } from './liuRengSnapshotSlice.js';",
      "import {",
      "\tPAIPAN_OPTIONS,",
      "\tZHISHI_OPTIONS,",
      "\tYUEJIA_QIJU_OPTIONS,",
      "\tQIJU_METHOD_OPTIONS,",
      "\tKONG_MODE_OPTIONS,",
      "\tMA_MODE_OPTIONS,",
      "\tSCHOOL_OPTIONS,",
      "\tZHIRUN_LEAP_OPTIONS,",
      "\tGODS_PRESET_OPTIONS,",
      "\tANGAN_MODE_OPTIONS,",
      "\tJIGONG_MODE_OPTIONS,",
      "\tSHIFT_ZHIFU_OPTIONS,",
      "\tDAYJIA_JU_OPTIONS,",
      "\tKEJIA_FENDUN_OPTIONS,",
      "\tJINHAN_MENPAI_OPTIONS,",
      "\tYEARJIA_JU_OPTIONS,",
      "\tgetXunHead,",
      "\tGUXU,",
      "\tbuildDunJiaSnapshotText,",
      "} from '../qimen/DunJiaCalc.js';",
      "import { BAGONG_PALACE_ORDER, BAGONG_PALACE_NAME, buildQimenBaGongPanelData, XUN_SHOU_TO_LIUYI } from '../qimen/DunJiaBaGongRules.js';",
      "import { TAIYI_STYLE_OPTIONS, TAIYI_ACCUM_OPTIONS, buildTaiyiSnapshotLines } from './core/TaiYiCore.js';",
      "import { applyTaiyiSchool, DEFAULT_TAIYI_SCHOOL, TAIYI_SCHOOL_OPTIONS } from '../taiyi/taiyiSchool.js';",
      "import { buildTaiyiSnapshotText, TIME_BASIS_OPTIONS as TAIYI_TIME_BASIS_OPTIONS } from './taiyiSnapshotSlice.js';",
      "import { appendPlanetHouseInfo } from './planetHouseInfo.js';",
      "import { buildSanShiZiweiSihuaSnapshotLines } from './sanShiZiWeiSihuaSlice.js';",
      "import { definePageSettings } from '../acg/pageSettingsStore.js';",
    ],
    regions: [
      { start: "const BRANCH_ORDER = '子丑寅卯辰巳午未申酉戌亥'.split('');", endIncludes: "// ===== horosa_sanshi_render_slice_v1" },
    ],
  },
  {
    dest: "sanShiZiWeiSihuaSlice.js",
    source: "components/sanshi/SanShiZiWeiSihua.js",
    imports: [
      "import { getLayerSihua } from './ziWeiHelperSlice.js';",
      "import { buildDaxianItems, buildLiunianItems, houseName } from '../../renderers/ziwei/ziweiLuck';",
      "import * as ZWConst from './zwConstSihuaSlice.js';",
    ],
    regions: [
      { start: "function pickYearGan(chart){", endBrace: true },
      { start: "export function buildSanShiZiweiSihuaSnapshotLines(chart, daxianIdx, liunianIdx){", endBrace: true },
    ],
  },
  {
    dest: "liuRengSnapshotSlice.js",
    source: "components/lrzhan/LiuRengMain.js",
    imports: [
      "import * as AstroConst from '../../renderers/astroClassical/astroConst.js';",
      "import * as LRConst from '../liureng/LRConst.js';",
      "import ChuangChart from '../liureng/ChuangChart.js';",
      "import { resolveLiuRengTwelvePanStyle } from '../liureng/LRPanStyle.js';",
      "import { normalizeLiuRengJiangName } from '../liureng/LRShenJiangDoc.js';",
      "import { buildXiangContext } from '../liureng/LRXiangDoc.js';",
      "import { computeFrontendShenSha, computeYearShenSha, computeMonthShenSha } from '../liureng/LRShenShaDoc.js';",
      "import { detectJianChuan } from '../liureng/LRJianChuanDoc.js';",
      "import { analyzeKongLocations, analyzeDunGan, analyzeNianMing } from '../liureng/LRKongDunNianDoc.js';",
      "import { ZHANDUAN_DOC } from '../liureng/LRZhanDuanDoc.js';",
      "import { matchBiFa } from '../liureng/LRBiFaDoc.js';",
      "import { liurengWangXiang, judgeKongWang } from '../liureng/LRZhangSheng.js';",
      "import { sanChuanRelationSnapshotLines } from '../liureng/LRSanChuanRelationMini.jsx';",
      "import {",
      "\tbuildLiuRengReferenceBundle,",
      "\tbuildReferenceDocumentText,",
      "\tbuildOverviewReferenceText,",
      "\tXIAO_JU_REFERENCE_TAB_KEYS,",
      "\tbuildQiZhengItems,",
      "} from '../liureng/liurenReference.js';",
    ],
    regions: [
      { start: "function fmtValue(value){", endBrace: true },
      { start: "export function appendMapSection(lines, title, obj){", endBrace: true },
      { start: "function getPlanetObject(chartObj, planetId){", endBrace: true },
      { start: "function appendReferenceSnapshotSection(lines, title, refs, type = 'common'){", endIncludes: "export const QI_METHODS = [" },
      { start: "export const QI_METHODS = [", endIncludes: "export const LIURENG_PAGE_SETTINGS" },
      { start: "const MAOYOU_DAY_BRANCHES = ", endIncludes: "export function buildLiuRengCastOverride" },
      { start: "export function buildLiuRengCastOverride(chartObj, opts){", endBrace: true },
      { start: "export function buildLiuRengPanRows(layout){", endIncludes: "export function buildLiuRengSnapshotText" },
      { start: "export function buildLiuRengSnapshotText(params, liureng, runyear, chartObj, guirengType, zhangshengElem, gender, castOpts){", endBrace: true },
    ],
  },
  {
    dest: "taiyiSnapshotSlice.js",
    source: "components/taiyi/TaiYiCalc.js",
    imports: ["import { buildTaiyiSnapshotLines } from './core/TaiYiCore.js';"],
    regions: [
      { start: "export const TIME_BASIS_OPTIONS = [", endLine: "];" },
      { start: "export function buildTaiyiSnapshotText(pan){", endBrace: true },
      { start: "function formatSnapshotValue(value){", endBrace: true },
    ],
  },
  {
    dest: "ziWeiHelperSlice.js",
    source: "components/ziwei/ZiWeiHelper.js",
    imports: ["import * as ZWConst from './zwConstSihuaSlice.js';"],
    regions: [{ start: "export function getLayerSihua(chartObj, gan){", endBrace: true }],
  },
  {
    dest: "zwConstSihuaSlice.js",
    source: "constants/ZWConst.js",
    imports: ["import { SIHUA_BASE as ZW_SIHUA_BASE, sihuaTable as zwSihuaTable } from './ziweiSchools.js';"],
    regions: [{ start: "export const SiHuaTables = {", endBrace: false, endIncludes: "export const ZWColor = {" }],
  },
  {
    dest: "ziweiSchools.js",
    source: "components/ziwei/ziweiSchools.js",
    imports: [],
    whole: true,
  },
  {
    dest: "astroHelper.js",
    source: "components/astro/AstroHelper.js",
    imports: [],
    regions: [{ start: "export function splitDegree(degree){", endBrace: true }],
  },
  {
    dest: "planetHouseInfo.js",
    source: "utils/planetHouseInfo.js",
    imports: [],
    whole: true,
  },
  {
    dest: "core/TaiYiCore.js",
    source: "components/sanshi/core/TaiYiCore.js",
    imports: [],
    whole: true,
    normalizations: [{ from: "export * from '../../taiyi/core/TaiYiCore';", to: "export * from '../../taiyi/TaiYiCore.js';", count: 1 }],
  },
];

function generateVendored() {
  const meta = {};
  for (const spec of VENDORED) {
    const sourceText = readRaw(path.join(workspace, spec.source));
    const sourceHash = sha(sourceText);
    let body;
    const regions = [];
    const normalizations = spec.normalizations ? spec.normalizations.slice() : [];
    if (spec.whole) {
      body = sourceText;
      for (const op of normalizations) {
        const found = body.split(op.from).length - 1;
        if (found < 1) throw new Error(`${spec.dest}: 归一化目标未找到 ${op.from}`);
        body = body.split(op.from).join(op.to);
      }
    } else {
      const parts = spec.regions.map((r) => {
        const region = sliceRegion(sourceText, r);
        regions.push({
          startLine: region.startLine,
          endLine: region.endLine,
          sha256: sha(region.text),
        });
        // 生成期自校：切片正文必须与原版区间逐字节一致（此处即取原文，断言以防未来改动引入漂移）。
        const roundTrip = sourceText.split("\n").slice(region.startLine - 1, region.endLine).join("\n");
        if (roundTrip !== region.text) throw new Error(`${spec.dest}: 区间还原不一致`);
        return region.text;
      });
      body = parts.join("\n");
    }
    const header = [
      `${HEADER_BEGIN} 星阙原版逐字移植（Windows Horosa-Web）`,
      ` * 原版路径: ${spec.source}`,
      ` * 原版 sha256: ${sourceHash}`,
      spec.whole
        ? ` * 区间: 整文件逐字节复制（正文 = 原版全文${normalizations.length ? `，含 ${normalizations.length} 处 import 归一化` : ""}）`
        : ` * 区间: ${regions.map((r) => `${r.startLine}-${r.endLine}`).join(" / ")}（逐字切片，区间 sha256 见 meta.files）`,
      ` * 归一化 ${normalizations.length} 处声明变更，逐条见 web/tests/fixtures/sanshi-original-source-oracle.json（meta.files["${spec.dest}"]）`,
      ` * 正文与原版逐字一致；还原校验: web/tests/sanshi-original-source-parity.test.ts`,
      ` */// ── vendored-imports-begin ──`,
    ].join("\n");
    // 整文件复制：正文即原版全文（自带行尾），不再追加换行，保证「剥头 → 逆向归一化」逐字节还原。
    const bodyTail = spec.whole ? "" : "\r\n";
    const fileText = `${header}\n${spec.imports.join("\n")}${spec.imports.length ? "\n" : ""}${BODY_MARK}${body}${bodyTail}`;
    fs.mkdirSync(path.dirname(path.join(outDir, spec.dest)), { recursive: true });
    fs.writeFileSync(path.join(outDir, spec.dest), fileText, "utf8");
    meta[spec.dest] = {
      source: spec.source,
      kind: spec.whole ? "whole" : "regions",
      originalSha256: sourceHash,
      vendoredSha256: sha(fileText),
      // 正文域 = 落盘文件里 bodyMark 之后的全部字节（CRLF 原样保留；区间切片追加末尾换行）
      bodySha256: sha(`${body}${bodyTail}`),
      regions,
      normalizations,
    };
  }
  return meta;
}

// ───────────────────────── 金标执行 ─────────────────────────
const ENTRY = `import * as Core from './sanshiUnitedCore.js';
import * as Sections from './sanshiSnapshotSections.js';
import * as LiuRengSlice from './liuRengSnapshotSlice.js';
import * as TaiyiSlice from './taiyiSnapshotSlice.js';
import * as ZiweiSlice from './sanShiZiWeiSihuaSlice.js';
import * as ZiWeiHelper from './ziWeiHelperSlice.js';
import * as ZWConstSlice from './zwConstSihuaSlice.js';
import * as ZiweiSchools from './ziweiSchools.js';
import * as AstroHelper from './astroHelper.js';
import * as PlanetHouse from './planetHouseInfo.js';
import * as TaiyiCore from './core/TaiYiCore.js';
import { calcDunJia, buildDunJiaSnapshotText, buildLocalJieqiYearSeed } from '../qimen/DunJiaCalc.js';
import { computeTaiyiPan } from '../taiyi/compute';
import { buildLiuRengReferenceBundle } from '../liureng/liurenReference.js';
module.exports = { Core, Sections, LiuRengSlice, TaiyiSlice, ZiweiSlice, ZiWeiHelper, ZWConstSlice, ZiweiSchools, AstroHelper, PlanetHouse, TaiyiCore, calcDunJia, buildDunJiaSnapshotText, buildLocalJieqiYearSeed, computeTaiyiPan, buildLiuRengReferenceBundle };`;

async function loadBundle() {
  const bundle = await esbuild.build({
    stdin: { contents: ENTRY, resolveDir: outDir, sourcefile: "sanshi-oracle-entry.js", loader: "js" },
    bundle: true, write: false, platform: "node", format: "cjs", target: "node20",
    nodePaths: [path.join(mobileWeb, "node_modules")], logLevel: "warning",
  });
  const outPath = path.join(outDir, "__sanshi_oracle.cjs");
  const mod = new Module(outPath);
  mod.filename = outPath;
  mod.paths = module.paths;
  mod._compile(bundle.outputFiles[0].text, outPath);
  return mod.exports;
}

// 农历四柱（与原版后端 /nongli 同字段；仅作输入，不作结果）。
function buildNongli(date, time) {
  const [y, m, d] = date.split("-").map(Number);
  const [hh, mm, ss] = time.split(":").map(Number);
  const solar = Solar.fromYmdHms(y, m, d, hh || 0, mm || 0, ss || 0);
  const lunar = solar.getLunar();
  const prev = lunar.getPrevJieQi ? lunar.getPrevJieQi(false) : lunar.getPrevJie();
  const prevSolar = prev && prev.getSolar ? prev.getSolar() : null;
  const dayDiff = prevSolar && solar.subtract ? solar.subtract(prevSolar) : 0;
  return {
    year: lunar.getYearInGanZhi(),
    yearJieqi: lunar.getYearInGanZhiByLiChun ? lunar.getYearInGanZhiByLiChun() : lunar.getYearInGanZhi(),
    monthGanZi: lunar.getMonthInGanZhi(),
    dayGanZi: lunar.getDayInGanZhi(),
    time: lunar.getTimeInGanZhi(),
    month: `${Math.abs(lunar.getMonth()) === 1 ? "正" : ["", "一", "二", "三", "四", "五", "六", "七", "八", "九", "十", "冬", "腊"][Math.abs(lunar.getMonth())]}月`,
    day: lunar.getDayInChinese(),
    leap: lunar.getMonth() < 0,
    jieqi: prev && prev.getName ? prev.getName() : "",
    jiedelta: prev && prev.getName ? `${prev.getName()}后第${Math.max(1, dayDiff + 1)}天` : "",
    birth: `${date} ${time}`,
  };
}

function fakeField(date, time) {
  return {
    value: {
      format(fmt) {
        if (fmt === "YYYY-MM-DD") return date;
        if (fmt === "HH:mm:ss") return time;
        if (fmt === "HH:mm") return time.slice(0, 5);
        if (fmt === "YYYY") return date.slice(0, 4);
        return `${date} ${time}`;
      },
    },
  };
}

/** 真盘输入：取自既有 astropy 金标 fixture（relative-extra-original-source-oracle.json 的 timespace/marks 盘面），
 *  非本脚本造数。 */
function loadRealCharts() {
  const fixture = JSON.parse(readRaw(path.join(mobileWeb, "tests", "fixtures", "relative-extra-original-source-oracle.json")));
  const charts = {};
  fixture.cases.pairs.forEach((pair, idx) => {
    if (pair.expected && pair.expected.timespace && pair.expected.timespace.chart) {
      charts[`rel${idx}-ts`] = { origin: `relative-extra-original-source-oracle.json cases.pairs[${idx}].expected.timespace.chart`, ...pair.expected.timespace.chart };
    }
    if (pair.expected && pair.expected.marks && pair.expected.marks.chart) {
      charts[`rel${idx}-mk`] = { origin: `relative-extra-original-source-oracle.json cases.pairs[${idx}].expected.marks.chart`, ...pair.expected.marks.chart };
    }
  });
  return charts;
}

async function buildCases(mod, charts) {
  const { Core, Sections, LiuRengSlice, TaiyiSlice, ZiweiSlice, ZiWeiHelper, ZWConstSlice, ZiweiSchools, AstroHelper, PlanetHouse, TaiyiCore, calcDunJia, computeTaiyiPan, buildLiuRengReferenceBundle, buildLocalJieqiYearSeed } = mod;
  const cases = [];
  const add = (fn, args, invoke) => {
    let expected;
    try {
      expected = invoke();
      expected = expected === undefined ? null : JSON.parse(JSON.stringify(expected));
    } catch (error) {
      expected = { __error: String(error && error.message ? error.message : error) };
    }
    cases.push({ fn, args, expected });
  };

  const DATES = [
    ["2026-10-17", "12:00:00"],
    ["2000-01-01", "00:00:00"],
    ["1990-05-18", "16:30:25"],
    ["1984-02-02", "23:30:00"],
    ["2012-02-29", "06:00:00"],
    ["1969-12-31", "23:59:59"],
    ["2023-03-22", "05:05:05"],
    ["1949-10-01", "15:00:00"],
    ["799-06-01", "08:00:00"],
    ["2099-12-31", "22:00:00"],
  ];
  const NOONGLI = DATES.map(([date, time]) => ({ date, time, nongli: buildNongli(date, time) }));
  const chartKeys = Object.keys(charts);
  const chartOf = (key, nongli, isDiurnal) => ({ ...charts[key], nongli, ...(isDiurnal === undefined ? {} : { isDiurnal }) });

  const QIMEN_BASE = { ...Core.QIMEN_OPTIONS };
  const qimenVariants = [
    ["default", {}],
    ["feipan", { school: "飞盘" }],
    ["yinpan-shuzi", { school: "转盘", qijuMethod: "shuzi", shuziReportNumber: "7" }],
    ["jinhan", { paiPanType: 6, jinhanMenPai: "shun" }],
    ["maoshan", { qijuMethod: "maoshan" }],
    ["godsPreset", { godsPreset: "gouchen_zhuque", anGanMode: "time" }],
  ];
  const taiyiVariants = [
    ["default", { style: 3, tn: 0 }],
    ["nian-ji", { style: 0, tn: 1 }],
    ["ming", { style: 5, tn: 2, sex: 0 }],
  ];
  const lrVariants = [
    ["default", {}],
    ["jieqi", { yueJiangMethod: "jieqi" }],
    ["richan", { yueJiangMethod: "richan", solarYear: 2026 }],
    ["maoyou", { fenZhouYe: "maoyou" }],
    ["yinshen", { fenZhouYe: "yinshen" }],
    ["sehhai-standard-both", { seHaiMethod: "standard", seHaiBoundary: "both" }],
    ["sehhai-mzj-neither-shiruke", { seHaiMethod: "mengzhongji", seHaiBoundary: "neither", shiRuKe: true }],
    ["suigui-yinyang", { yearShenShaSort: "suigui", yinyangSystem: "yinyang" }],
    ["huotu", { tuWangShuai: "huotu" }],
    ["zhan-wealth", { zhanCategory: "wealth" }],
  ];

  // ── 起局链：奇门 / 太乙 / 六壬三盘 ──
  const panFor = ({ date, time, nongli }, qimenOpts, taiyiOpts) => {
    const fields = { date: fakeField(date, time), time: fakeField(date, time) };
    const qimenOptions = { ...QIMEN_BASE, ...qimenOpts, timeAlg: 1 };
    const dunjia = calcDunJia(fields, nongli, qimenOptions, { year: Number(date.slice(0, 4)), isDiurnal: true });
    const taiyiRes = computeTaiyiPan({ date, time, ...taiyiOpts });
    const taiyi = taiyiRes && taiyiRes.ok ? taiyiRes.pan : null;
    return { fields, dunjia, taiyi, qimenOptions };
  };
  const layoutFor = (nongli, chartKey, castOverride) => {
    const chartObj = chartOf(chartKey, nongli, true);
    const lrLayout = Core.buildLiuRengLayout(chartObj, 2, castOverride);
    const keData = Core.buildKeData(lrLayout, chartObj);
    const sanChuan = Core.buildSanChuan(lrLayout, keData.raw, chartObj, castOverride);
    return { chartObj, lrLayout, keData, sanChuan };
  };

  // 1) 联合起局 + 合参快照（buildSanShiUnitedSnapshotText）
  NOONGLI.forEach((sample, idx) => {
    chartKeys.forEach((chartKey) => {
      if (idx % 2 === 1 && !chartKey.endsWith("ts")) return;   // 收敛用例数：奇数样本只跑 timespace 盘
      add("buildSanShiUnitedSnapshotText", [{ date: sample.date, time: sample.time, nongli: sample.nongli, chartKey, options: { sex: 1, timeAlg: 1, after23NewDay: 1 }, qimenOptions: {}, taiyiOptions: { style: 3, tn: 0 } }],
        () => {
          const { fields, dunjia, taiyi } = panFor(sample, {}, { style: 3, tn: 0 });
          const { chartObj, lrLayout, keData, sanChuan } = layoutFor(sample.nongli, chartKey, null);
          const liureng = { nongli: sample.nongli, nianMing: sample.nongli.year.slice(1), yue: lrLayout ? lrLayout.yue : "", timezi: lrLayout ? lrLayout.timezi : "", guizi: lrLayout ? lrLayout.guizi : "", fourColumns: dunjia.ganzhi };
          let liurengRefBundle = null;
          try { liurengRefBundle = buildLiuRengReferenceBundle(liureng, chartObj, 2, null, null); } catch (e) { liurengRefBundle = null; }
          return Core.buildSanShiUnitedSnapshotText({
            fields, options: { timeAlg: 1, sex: 1, after23NewDay: 1 }, nongli: sample.nongli,
            dunjia, taiyi, liureng, keData, sanChuan, lrLayout, liurengRefBundle,
            outerData: null, guirengType: 2, liurengChartForLr: chartObj, lrCastOverride: null, lrCastOpts: null, liurengRunYear: null,
          });
        });
    });
  });
  // 流派开关快照（同一时刻同一盘，逐轴切换）
  lrVariants.forEach(([label, lrOpts]) => {
    add("buildSanShiUnitedSnapshotText", [{ date: NOONGLI[0].date, time: NOONGLI[0].time, nongli: NOONGLI[0].nongli, chartKey: chartKeys[0], lrOptionLabel: label, lrOptions: lrOpts, options: { sex: 1, timeAlg: 1 } }],
      () => {
        const sample = NOONGLI[0];
        const { fields, dunjia, taiyi } = panFor(sample, {}, { style: 3, tn: 0 });
        const castOverride = Core.buildSanshiLiuRengCastOverride(chartOf(chartKeys[0], sample.nongli, true), lrOpts);
        const { chartObj, lrLayout, keData, sanChuan } = layoutFor(sample.nongli, chartKeys[0], castOverride);
        const liureng = { nongli: sample.nongli, nianMing: sample.nongli.year.slice(1), yue: lrLayout ? lrLayout.yue : "", timezi: lrLayout ? lrLayout.timezi : "", guizi: lrLayout ? lrLayout.guizi : "", fourColumns: dunjia.ganzhi };
        const lrCastOpts = Core.pickSanshiLiurengCastOpts(lrOpts, sample.nongli);
        let liurengRefBundle = null;
        try { liurengRefBundle = buildLiuRengReferenceBundle(liureng, chartObj, 2, null, castOverride); } catch (e) { liurengRefBundle = null; }
        return Core.buildSanShiUnitedSnapshotText({
          fields, options: { sex: 1, timeAlg: 1 }, nongli: sample.nongli,
          dunjia, taiyi, liureng, keData, sanChuan, lrLayout, liurengRefBundle,
          outerData: null, guirengType: 2, liurengChartForLr: chartObj, lrCastOverride: castOverride, lrCastOpts, liurengRunYear: null,
        });
      });
  });
  // 奇门/太乙口径快照
  qimenVariants.forEach(([label, qimenOpts]) => {
    add("buildSanShiUnitedSnapshotText", [{ date: NOONGLI[1].date, time: NOONGLI[1].time, nongli: NOONGLI[1].nongli, chartKey: chartKeys[0], qimenOptionLabel: label, qimenOptions: qimenOpts, options: { timeAlg: 1 } }],
      () => {
        const sample = NOONGLI[1];
        const { fields, dunjia, taiyi } = panFor(sample, qimenOpts, { style: 3, tn: 0 });
        const { chartObj, lrLayout, keData, sanChuan } = layoutFor(sample.nongli, chartKeys[0], null);
        const liureng = { nongli: sample.nongli, nianMing: sample.nongli.year.slice(1), yue: lrLayout ? lrLayout.yue : "", timezi: lrLayout ? lrLayout.timezi : "", guizi: lrLayout ? lrLayout.guizi : "", fourColumns: dunjia.ganzhi };
        let liurengRefBundle = null;
        try { liurengRefBundle = buildLiuRengReferenceBundle(liureng, chartObj, 2, null, null); } catch (e) { liurengRefBundle = null; }
        return Core.buildSanShiUnitedSnapshotText({
          fields, options: { timeAlg: 1 }, nongli: sample.nongli,
          dunjia, taiyi, liureng, keData, sanChuan, lrLayout, liurengRefBundle,
          outerData: null, guirengType: 2, liurengChartForLr: chartObj, lrCastOverride: null, lrCastOpts: null, liurengRunYear: null,
        });
      });
  });
  taiyiVariants.forEach(([label, taiyiOpts]) => {
    add("buildSanShiUnitedSnapshotText", [{ date: NOONGLI[2].date, time: NOONGLI[2].time, nongli: NOONGLI[2].nongli, chartKey: chartKeys[0], taiyiOptionLabel: label, taiyiOptions: taiyiOpts, options: { timeAlg: 1 } }],
      () => {
        const sample = NOONGLI[2];
        const { fields, dunjia, taiyi } = panFor(sample, {}, taiyiOpts);
        const { chartObj, lrLayout, keData, sanChuan } = layoutFor(sample.nongli, chartKeys[0], null);
        const liureng = { nongli: sample.nongli, nianMing: sample.nongli.year.slice(1), yue: lrLayout ? lrLayout.yue : "", timezi: lrLayout ? lrLayout.timezi : "", guizi: lrLayout ? lrLayout.guizi : "", fourColumns: dunjia.ganzhi };
        let liurengRefBundle = null;
        try { liurengRefBundle = buildLiuRengReferenceBundle(liureng, chartObj, 2, null, null); } catch (e) { liurengRefBundle = null; }
        return Core.buildSanShiUnitedSnapshotText({
          fields, options: { timeAlg: 1 }, nongli: sample.nongli,
          dunjia, taiyi, liureng, keData, sanChuan, lrLayout, liurengRefBundle,
          outerData: null, guirengType: 2, liurengChartForLr: chartObj, lrCastOverride: null, lrCastOpts: null, liurengRunYear: null,
        });
      });
  });
  // 边界：入参缺失（不产快照，显式空）
  add("buildSanShiUnitedSnapshotText", [{ mode: "empty-object" }], () => Core.buildSanShiUnitedSnapshotText({}));
  add("buildSanShiUnitedSnapshotText", [{ mode: "null" }], () => Core.buildSanShiUnitedSnapshotText(null));
  add("buildSanShiUnitedSnapshotText", [{ mode: "no-keData", date: NOONGLI[0].date, time: NOONGLI[0].time, nongli: NOONGLI[0].nongli }],
    () => {
      const { fields, dunjia, taiyi } = panFor(NOONGLI[0], {}, { style: 3, tn: 0 });
      return Core.buildSanShiUnitedSnapshotText({ fields, options: {}, nongli: NOONGLI[0].nongli, dunjia, taiyi, liureng: null, keData: null, sanChuan: null, lrLayout: null });
    });
  // 面板口径快照（与移动端 compute.ts 同一装配：qimenOptions = {...QIMEN_OPTIONS, ...options, sex, timeAlg}）
  [["2026-10-17", "12:00:00", "rel0-ts"], ["2000-01-01", "00:00:00", "rel1-ts"], ["1984-02-02", "23:30:00", "rel2-ts"]].forEach(([date, time, chartKey], idx) => {
    const sample = NOONGLI.find((n) => n.date === date && n.time === time) || { date, time, nongli: buildNongli(date, time) };
    add("buildSanShiUnitedSnapshotText", [{ date, time, nongli: sample.nongli, chartKey, panel: true, options: { guireng: 2 }, panelIndex: idx }],
      () => {
        const fields = { date: fakeField(date, time), time: fakeField(date, time) };
        const qimenOptions = { ...QIMEN_BASE, guireng: 2, sex: 1, timeAlg: 0 };
        const seedYear = Number(date.slice(0, 4));
        const jieqiYearSeeds = {};
        [seedYear - 1, seedYear, seedYear + 1].forEach((y) => { const seed = buildLocalJieqiYearSeed(y, "+08:00"); if (seed) jieqiYearSeeds[y] = seed; });
        const dunjia = calcDunJia(fields, sample.nongli, qimenOptions, { year: seedYear, jieqiYearSeeds, isDiurnal: undefined });
        const taiyiRes = computeTaiyiPan({ date, time, style: 3, tn: 0, sex: 1 });
        const lrNongli = Core.buildLrNongli(sample.nongli, dunjia);
        const chartForLr = { ...charts[chartKey], nongli: lrNongli };   // 与 compute.ts 同序：先并 lrNongli 再算流派覆盖
        const lrCastOverride = Core.buildSanshiLiuRengCastOverride(chartForLr, { guireng: 2 });
        const lrLayout = Core.buildLiuRengLayout(chartForLr, 2, lrCastOverride);
        const keData = Core.buildKeData(lrLayout, chartForLr);
        const sanChuan = Core.buildSanChuan(lrLayout, keData.raw, chartForLr, lrCastOverride);
        const liureng = {
          nongli: lrNongli, nianMing: sample.nongli.year.slice(1),
          yue: lrLayout ? lrLayout.yue : "", timezi: lrLayout ? lrLayout.timezi : "", guizi: lrLayout ? lrLayout.guizi : "",
          fourColumns: {
            year: dunjia && dunjia.ganzhi ? (dunjia.ganzhi.year || "") : "",
            month: dunjia && dunjia.ganzhi ? (dunjia.ganzhi.month || "") : "",
            day: dunjia && dunjia.ganzhi ? (dunjia.ganzhi.day || "") : "",
            time: dunjia && dunjia.ganzhi ? (dunjia.ganzhi.time || "") : "",
          },
        };
        let liurengRefBundle = null;
        try { liurengRefBundle = buildLiuRengReferenceBundle(liureng, chartForLr, 2, null, lrCastOverride); } catch (e) { liurengRefBundle = null; }
        const outerData = Core.buildOuterData(charts[chartKey], "ecliptic");
        return Core.buildSanShiUnitedSnapshotText({
          fields, options: { guireng: 2 }, nongli: sample.nongli, displaySolarTime: "",
          liureng, dunjia, taiyi: taiyiRes && taiyiRes.ok ? taiyiRes.pan : null,
          keData, sanChuan, lrLayout, liurengRefBundle, outerData, guirengType: 2,
          liurengChartForLr: chartForLr, lrCastOverride, lrCastOpts: Core.pickSanshiLiurengCastOpts({ guireng: 2 }, lrNongli), liurengRunYear: null, ziweiSihua: null,
        });
      });
  });

  // 带真实外圈数据（星/宫位）的快照
  chartKeys.slice(0, 2).forEach((chartKey) => {
    ["ecliptic", "equatorial"].forEach((coord) => {
      add("buildSanShiUnitedSnapshotText", [{ date: NOONGLI[3].date, time: NOONGLI[3].time, nongli: NOONGLI[3].nongli, chartKey, coord, options: { sex: 0, timeAlg: 0 } }],
        () => {
          const sample = NOONGLI[3];
          const { fields, dunjia, taiyi } = panFor(sample, {}, { style: 3, tn: 0 });
          const { chartObj, lrLayout, keData, sanChuan } = layoutFor(sample.nongli, chartKey, null);
          const outerData = Core.buildOuterData(charts[chartKey], coord);
          const liureng = { nongli: sample.nongli, nianMing: sample.nongli.year.slice(1), yue: lrLayout ? lrLayout.yue : "", timezi: lrLayout ? lrLayout.timezi : "", guizi: lrLayout ? lrLayout.guizi : "", fourColumns: dunjia.ganzhi };
          let liurengRefBundle = null;
          try { liurengRefBundle = buildLiuRengReferenceBundle(liureng, chartObj, 2, null, null); } catch (e) { liurengRefBundle = null; }
          return Core.buildSanShiUnitedSnapshotText({
            fields, options: { timeAlg: 0, sex: 0 }, nongli: sample.nongli,
            dunjia, taiyi, liureng, keData, sanChuan, lrLayout, liurengRefBundle,
            outerData, guirengType: 2, liurengChartForLr: chartObj, lrCastOverride: null, lrCastOpts: null, liurengRunYear: null,
          });
        });
    });
  });

  // 2) 六壬层三件（buildLiuRengLayout / buildKeData / buildSanChuan）
  NOONGLI.forEach((sample) => {
    [0, 1, 2].forEach((guireng) => {
      add("buildLiuRengLayout", [{ date: sample.date, time: sample.time, nongli: sample.nongli, chartKey: chartKeys[0], guireng }],
        () => Core.buildLiuRengLayout(chartOf(chartKeys[0], sample.nongli, true), guireng, null));
      add("buildKeData", [{ date: sample.date, time: sample.time, nongli: sample.nongli, chartKey: chartKeys[0], guireng }],
        () => {
          const chartObj = chartOf(chartKeys[0], sample.nongli, true);
          const layout = Core.buildLiuRengLayout(chartObj, guireng, null);
          return Core.buildKeData(layout, chartObj);
        });
      add("buildSanChuan", [{ date: sample.date, time: sample.time, nongli: sample.nongli, chartKey: chartKeys[0], guireng }],
        () => {
          const chartObj = chartOf(chartKeys[0], sample.nongli, true);
          const layout = Core.buildLiuRengLayout(chartObj, guireng, null);
          const keData = Core.buildKeData(layout, chartObj);
          return Core.buildSanChuan(layout, keData.raw, chartObj, null);
        });
    });
  });
  // 三件 + 涉害/换将覆盖（覆盖面：非默认流派）
  lrVariants.slice(1).forEach(([label, lrOpts]) => {
    add("buildSanChuan", [{ date: NOONGLI[4].date, time: NOONGLI[4].time, nongli: NOONGLI[4].nongli, chartKey: chartKeys[2], isDiurnal: false, lrOptionLabel: label, lrOptions: lrOpts }],
      () => {
        const sample = NOONGLI[4];
        const chartObj = chartOf(chartKeys[2], sample.nongli, false);
        const castOverride = Core.buildSanshiLiuRengCastOverride(chartObj, lrOpts);
        const layout = Core.buildLiuRengLayout(chartObj, 2, castOverride);
        const keData = Core.buildKeData(layout, chartObj);
        return Core.buildSanChuan(layout, keData.raw, chartObj, castOverride);
      });
  });

  // 3) 外圈（buildOuterData / getOuterChartKey / getChartYue / isDiurnal 提取）
  chartKeys.forEach((chartKey) => {
    ["ecliptic", "equatorial"].forEach((coord) => {
      add("buildOuterData", [{ chartKey, chartMode: "raw", coord }], () => Core.buildOuterData(charts[chartKey], coord));
    });
    add("buildOuterData", [{ chartKey: null, missing: "no-chart" }], () => Core.buildOuterData(null, "ecliptic"));
    add("getOuterChartKey", [{ chartKey, chartMode: "raw" }], () => Core.getOuterChartKey({ chart: charts[chartKey] }));
    add("getOuterChartKey", [{ chartKey: null, missing: true }], () => Core.getOuterChartKey(null));
    add("getChartYue", [{ chartKey, chartMode: "raw" }], () => Core.getChartYue(charts[chartKey]));
    add("getChartYue", [{ chartKey: null, missing: true }], () => Core.getChartYue(null));
    add("extractIsDiurnalFromChartWrap", [{ chartKey, chartMode: "raw", isDiurnal: true }], () => Core.extractIsDiurnalFromChartWrap({ chart: { ...charts[chartKey], isDiurnal: true } }));
    add("extractIsDiurnalFromChartWrap", [{ chartKey, chartMode: "raw", isDiurnal: false }], () => Core.extractIsDiurnalFromChartWrap({ chart: { ...charts[chartKey], isDiurnal: false } }));
  });

  // 4) 外圈布局纯函数
  const BRANCHES = "子丑寅卯辰巳午未申酉戌亥".split("");
  BRANCHES.forEach((branch) => {
    [10, 14, 18].forEach((font) => {
      add("getOuterLabelLayout", [{ branch, houseFont: font }], () => Core.getOuterLabelLayout(branch, font));
      add("getOuterStarsLayout", [{ branch, starFont: font }], () => Core.getOuterStarsLayout(branch, font));
    });
    ["flex-start", "center", "flex-end"].forEach((justify) => {
      [0, 1, 2, 3, 4].forEach((len) => {
        add("padOuterStarsRow", [{ row: branch.slice(0, len).split(""), perRow: 3, rowJustify: justify }], () => Core.padOuterStarsRow(branch.slice(0, len).split(""), 3, justify));
      });
    });
  });
  ["year", "month", "day", "time", "none"].forEach((key) => {
    add("buildPillarFromPan", [{ key }], () => Core.buildPillarFromPan({ ganzhi: { year: "丙午", month: "癸巳", day: "戊戌", time: "庚申" } }, key));
  });
  add("buildPillarFromPan", [{ key: "year", missing: true }], () => Core.buildPillarFromPan(null, "year"));

  // 5) 旬 / 虚实 / 神煞
  NOONGLI.forEach((sample) => {
    const pan = { ganzhi: { year: sample.nongli.year, month: sample.nongli.monthGanZi, day: sample.nongli.dayGanZi, time: sample.nongli.time } };
    add("computeSanshiXun", [{ pan }], () => Core.computeSanshiXun(pan));
  });
  add("computeSanshiXun", [{ pan: null }], () => Core.computeSanshiXun(null));
  add("computeSanshiXun", [{ pan: { xunShou: "甲寅", fuTou: "甲寅癸", xunkong: { 日空: "子丑", 时空: "寅卯" } } }], () => Core.computeSanshiXun({ xunShou: "甲寅", fuTou: "甲寅癸", xunkong: { 日空: "子丑", 时空: "寅卯" } }));
  NOONGLI.forEach((sample) => {
    const pan = { ganzhi: { year: sample.nongli.year, month: sample.nongli.monthGanZi, day: sample.nongli.dayGanZi, time: sample.nongli.time } };
    add("buildSanshiWeakSolid", [{ pan }], () => Core.buildSanshiWeakSolid(pan));
  });
  add("buildSanshiWeakSolid", [{ pan: null }], () => Core.buildSanshiWeakSolid(null));
  [
    ["empty", null],
    ["items", { shenSha: { allItems: [{ name: "日德", value: "寅" }, { name: "墓贵", value: "未" }, { name: "驿马", value: "申" }] } }],
    ["allItems-empty", { shenSha: { allItems: [] } }],
    ["no-shensha", { ganzhi: {} }],
  ].forEach(([label, input]) => {
    add("buildShenShaMap", [{ label, input }], () => Core.buildShenShaMap(input));
  });

  // 6) 文本/格式工具
  ["贵人", "螣蛇", "腾蛇", "勾陈", "天后", "天乙贵人", "", null, "甲"].forEach((name) => {
    add("shortTianJiang", [{ name }], () => Core.shortTianJiang(name));
  });
  ["甲子", "癸巳", "子", "甲", "", null, "庚申"].forEach((gz) => {
    add("splitGanZhi", [{ gz }], () => Core.splitGanZhi(gz));
    add("getGanzhiParts", [{ gz }], () => Core.getGanzhiParts(gz));
  });
  NOONGLI.forEach((sample) => {
    add("fmtDirect", [{ date: sample.date, time: sample.time }], () => Core.fmtDirect({ date: fakeField(sample.date, sample.time), time: fakeField(sample.date, sample.time) }));
    add("fmtSolar", [{ date: sample.date, time: sample.time, nongli: sample.nongli }], () => Core.fmtSolar({ date: fakeField(sample.date, sample.time), time: fakeField(sample.date, sample.time) }, { realSunTime: sample.nongli.birth }, sample.nongli, sample.nongli.birth));
  });
  [NOONGLI[0].nongli, { month: "正月", day: "廿四" }, null].forEach((nongli) => {
    add("fmtLunar", [{ nongli }], () => Core.fmtLunar(nongli));
  });
  [[5, 0, 10], [0, 0, 10], [10, 5, 7], [-3, 0, 10], [12, 0, 10]].forEach(([val, min, max]) => {
    add("clamp", [{ val, min, max }], () => Core.clamp(val, min, max));
  });
  [["", "d"], ["x", "d"], [0, "d"], [null, "d"], [undefined, "d"], [false, "d"]].forEach(([v, d]) => {
    add("safe", [{ v: v === undefined ? null : v, nullish: v === undefined, d }], () => Core.safe(v === undefined ? undefined : v, d));
  });

  // 7) 提示（meaning tips）
  [
    ["null", null],
    ["blocks", { title: "天盘干", blocks: [{ type: "subTitle", text: "甲" }, { text: "<b>加</b>乙" }, { type: "blank" }, { type: "divider" }, { type: "text", text: "三奇" }] }],
    ["title-only", { title: "值符" }],
  ].forEach(([label, tipObj]) => {
    add("toQimenMeaningTip", [{ label, tip: tipObj }], () => Core.toQimenMeaningTip(tipObj));
  });
  // mergeMeaningTips 为原版私有函数（不经导出面），经公开的 buildOuterHouseMeaningTip /
  // buildOuterStarMeaningTip 覆盖其多块合并路径（含空串/标题/分隔符裁剪）。
  [["1宫"], ["1", "3"], ["13"], ["x"], ["1", "12"], [], ["1", "2", "3", "4"], ["0"], ["12", "1"]].forEach((houses, idx) => {
    add("buildOuterHouseMeaningTip", [{ idx, houses }], () => Core.buildOuterHouseMeaningTip(houses));
  });
  BRANCHES.forEach((branch) => {
    add("buildOuterBranchMeaningTip", [{ branch }], () => Core.buildOuterBranchMeaningTip(branch));
  });
  [
    ["sun", { objId: "Sun", shortTxt: "日0", fullTxt: "太阳0°12" }],
    ["moon", { objId: "Moon", shortTxt: "月1", fullTxt: "月亮1°03" }],
    ["plain", { shortTxt: "升2" }],
    ["null", null],
  ].forEach(([label, star]) => {
    add("buildOuterStarMeaningTip", [{ label, star }], () => Core.buildOuterStarMeaningTip(star));
  });

  // 8) 六壬 castOverride / castOpts 选取
  lrVariants.forEach(([label, lrOpts]) => {
    add("pickSanshiLiurengCastOpts", [{ label, lrOptions: lrOpts, nongli: NOONGLI[0].nongli }], () => Core.pickSanshiLiurengCastOpts({ ...lrOpts, solarYear: 2026 }, NOONGLI[0].nongli));
    add("buildSanshiLiuRengCastOverride", [{ label, lrOptions: lrOpts, date: NOONGLI[0].date, time: NOONGLI[0].time, nongli: NOONGLI[0].nongli, chartKey: chartKeys[0] }],
      () => Core.buildSanshiLiuRengCastOverride({ ...charts[chartKeys[0]], nongli: { ...NOONGLI[0].nongli }, isDiurnal: true }, lrOpts));
  });
  add("buildSanshiLiuRengCastOverride", [{ missing: true }], () => Core.buildSanshiLiuRengCastOverride(null, {}));

  // 9) 快照段解析
  [
    ["raw", "[甲]\n一\n二\n\n[乙]\n三"],
    ["empty", ""],
    ["null", null],
  ].forEach(([label, text]) => {
    add("parseSnapshotSections", [{ label, text }], () => Sections.parseSnapshotSections(text));
  });

  // 10) 紫微四化快照行（紫微盘未取数 → 空；四化随流派）
  add("buildSanShiZiweiSihuaSnapshotLines", [{ missing: true }], () => ZiweiSlice.buildSanShiZiweiSihuaSnapshotLines(null, 0, 0));
  add("getLayerSihua", [{ missing: true }], () => ZiWeiHelper.getLayerSihua(null, "甲"));
  add("getLayerSihua", [{ missing: "no-gan" }], () => ZiWeiHelper.getLayerSihua({ houses: [] }, ""));

  // 11) 换将方法 / 六壬断卦层快照（缺失依赖链的逐字切片，直接执行）
  chartKeys.forEach((chartKey) => {
    ["zhongqi", "jieqi", "richan"].forEach((method) => {
      add("getYueJiangByMethod", [{ chartKey, method }], () => LiuRengSlice.getYueJiangByMethod(charts[chartKey], method, 2026));
    });
  });
  NOONGLI.slice(0, 2).forEach((sample, idx) => {
    add("buildLiuRengSnapshotText", [{ date: sample.date, time: sample.time, nongli: sample.nongli, chartKey: chartKeys[idx], guireng: 2 }],
      () => {
        const chartObj = chartOf(chartKeys[idx], sample.nongli, true);
        const liureng = {
          nongli: sample.nongli, nianMing: sample.nongli.year.slice(1),
          yue: Core.getChartYue(chartObj), timezi: sample.nongli.time.slice(1), guizi: "未",
          fourColumns: {
            year: { ganzi: sample.nongli.year }, month: { ganzi: sample.nongli.monthGanZi },
            day: { ganzi: sample.nongli.dayGanZi }, time: { ganzi: sample.nongli.time },
          },
        };
        return LiuRengSlice.buildLiuRengSnapshotText(null, liureng, { year: "丙午", age: 26 }, chartObj, 2, "", 1, { castMethod: "zheng" });
      });
  });

  // 12) 太乙派生段文本（动态段切片）
  taiyiVariants.forEach(([label, taiyiOpts]) => {
    add("buildTaiyiSnapshotText", [{ label, date: NOONGLI[0].date, time: NOONGLI[0].time, taiyiOptions: taiyiOpts }],
      () => {
        const res = computeTaiyiPan({ date: NOONGLI[0].date, time: NOONGLI[0].time, ...taiyiOpts });
        if (!res.ok) throw new Error(`太乙盘缺失: ${res.error}`);
        return TaiyiSlice.buildTaiyiSnapshotText(res.pan);
      });
  });

  // 13) 常量表（随包数据的完整性由 sha256 与用例共同守）
  add("SANSHE_QIMEN_OPTIONS", [{ label: "qimen-options" }], () => Core.QIMEN_OPTIONS);
  add("SANSHE_PAGE_SETTINGS", [{ label: "page-settings-keys" }], () => Object.keys(Core.SANSHI_PAGE_SETTINGS || {}));
  add("SANSHE_LAYOUT_TABLES", [{ label: "layouts" }], () => ({ outer: Core.OUTER_RING_LAYOUT, lr: Core.LIU_RENG_RING_LAYOUT, qimen: Core.QIMEN_RING_POSITIONS, cornerPalaces: Array.from(Core.QIMEN_CORNER_PALACES || []), weakSolid: Core.WEAK_SOLID_POS }));
  add("SANSHE_SECTION_TITLES", [{ label: "section-titles" }], () => ({ taiyi: Sections.SANSHI_TAIYI_SECTION_TITLES, qimen: Sections.SANSHI_QIMEN_EXTRA_SECTIONS, liureng: Sections.SANSHI_LIURENG_DUANGUA_SECTIONS }));
  add("TAIYI_CORE_REEXPORT", [{ label: "taiyi-core" }], () => ({ styles: TaiyiCore.TAIYI_STYLE_OPTIONS, accums: TaiyiCore.TAIYI_ACCUM_OPTIONS }));
  add("ASTRO_HELPER_SPLIT_DEGREE", [{ label: "split-degree" }], () => [AstroHelper.splitDegree(13.85), AstroHelper.splitDegree(-0.5), AstroHelper.splitDegree(359.999)]);
  add("PLANET_HOUSE_INFO", [{ label: "planet-house" }], () => [PlanetHouse.appendPlanetHouseInfo("太阳", { house: 3, ruler: "太阳" }, { showHouse: 1, showRuler: 1 }), PlanetHouse.appendPlanetHouseInfo("月亮", { house: 3 }, { showHouse: 0, showRuler: 0 })]);
  add("ZIWEI_SCHOOLS_TABLE", [{ label: "sihua-table" }], () => ({ base: ZiweiSchools.SIHUA_BASE, zhongzhou: ZiweiSchools.sihuaTable("zhongzhou"), quanshu: ZiweiSchools.sihuaTable("quanshu") }));
  add("ZWCONST_ACTIVE_SIHUA", [{ label: "active-sihua" }], () => ({ active: ZWConstSlice.getActiveSiHuaGan()["庚"], hua: ZWConstSlice.SiHua.hua }));

  return cases;
}

async function main() {
  fs.mkdirSync(outDir, { recursive: true });
  const files = generateVendored();
  const mod = await loadBundle();
  const charts = loadRealCharts();
  const cases = await buildCases(mod, charts);
  const okCount = cases.filter((c) => !(c.expected && c.expected.__error)).length;
  const errors = cases.filter((c) => c.expected && c.expected.__error);
  if (cases.length < 300) throw new Error(`金标用例不足 300：${cases.length}`);
  if (errors.length) {
    console.error("⚠ 含异常用例：", errors.slice(0, 8).map((c) => `${c.fn}: ${c.expected.__error}`).join("\n"));
  }
  const fixture = {
    meta: {
      basis:
        "原版 astrostudyui/src/components/sanshi/* 的纯逻辑经 esbuild 独立执行；SanShiUnitedMain 取纯逻辑区（组件类不取），" +
        "LiuRengMain / TaiYiCalc / ZiWeiHelper / ZWConst / AstroHelper / planetHouseInfo 按其纯函数区段逐字切片执行并记录区间 sha256。" +
        "依赖（奇门 DunJiaCalc / 六壬 liurenReference 与 LR* 文档 / 太乙 core / astroClassical 常量）为移动端既有金标验收模块只读复用。" +
        "切片正文 sha256 与生成期自校（落盘前断言逐字节等于原版区间）；还原校验见 web/tests/sanshi-original-source-parity.test.ts。",
      originalRoot: path.relative(path.dirname(__dirname), workspace).replace(/\\/g, "/"),
      headerBegin: HEADER_BEGIN,
      bodyMark: BODY_MARK,
      files,
      engines: {
        "platform/qimen/DunJiaCalc.js": "既有金标验收奇门引擎（本地起局 calcDunJia / 快照 buildDunJiaSnapshotText）",
        "platform/liureng/*": "既有金标验收六壬引擎（LRConst / ChuangChart / liurenReference / LR* 文档）",
        "platform/taiyi/*": "既有金标验收太乙引擎（TaiYiCore 随包，含 taiyiSchool 覆盖层）",
        "renderers/astroClassical/astroConst.js|astroText.js|astroMeaningData.js": "既有逐字移植的星占常量/文案/词条",
        "renderers/ziwei/ziweiLuck.ts": "既有紫微运限构造器（buildDaxianItems / buildLiunianItems / houseName）",
        "platform/acg/pageSettingsStore.js": "既有逐字移植的排盘设置落盘（definePageSettings）",
      },
      chartInputs: Object.fromEntries(Object.entries(charts).map(([k, v]) => [k, v.origin || "inline"])),
      golden: {
        cases: cases.length,
        clean: okCount,
        functions: Array.from(new Set(cases.map((c) => c.fn))).sort(),
      },
    },
    charts,
    cases,
  };
  fs.writeFileSync(fixturePath, JSON.stringify(fixture), "utf8");
  console.log(`✓ vendored ${Object.keys(files).length} 文件 → ${path.relative(process.cwd(), outDir)}`);
  console.log(`✓ 金标 ${cases.length} 例（干净 ${okCount}）→ ${path.relative(process.cwd(), fixturePath)}`);
  console.log(`  函数: ${fixture.meta.golden.functions.join(", ")}`);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
