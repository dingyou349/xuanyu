// 演禽（万化仙禽 / xianqin）移植金标生成器。
//
// 两步：
// ① 把原版 components/yanqin/*.js（8 件）与 utils/lunarDomainGuard.js 逐字写入
//    web/src/platform/yanqin/（仅声明变更：import 路径；逐条记录在 fixture
//    meta.files[*].normalizations，可逆校验，见 tests/xianqin-engine.golden.test.ts）；
// ② 用 esbuild 直接打包执行**未改动的原版模块**（yanqinEngine/chaiziEngine/xiuyaoEngine/
//    yanqinSchools/yanqinConst/yanqinData），冻结金标 → web/tests/fixtures/yanqin-oracle.json。
//
// 演禽引擎是纯历法引擎（零后端、无星历依赖）；金标全程不触网。
//
// 运行：node scripts/generate-yanqin-oracle.cjs
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const Module = require("module");
const esbuild = require(path.join(__dirname, "..", "web", "node_modules", "esbuild"));

const repoRoot = path.join(__dirname, "..");
const OUT_DIR = path.join(repoRoot, "web", "src", "platform", "yanqin");
const FIXTURE = path.join(repoRoot, "web", "tests", "fixtures", "yanqin-oracle.json");

const wsRoot = path.join(
  process.env.USERPROFILE,
  "Desktop",
  "Horosa",
  "Horosa-Web-App-comprehensively-improved-Windows",
  "local",
  "workspace",
  "Horosa-Web-55c75c5b088252fbd718afeffa6d5bcb59254a0c",
);
const SRC = path.join(wsRoot, "astrostudyui", "src");
const YQ_DIR = path.join(SRC, "components", "yanqin");

const sha256 = (buf) => crypto.createHash("sha256").update(buf).digest("hex");

// ─────────────────────────── ① vendored 文件表（逐字 + 声明变更） ───────────────────────────
// ops 逐条声明、可逆向（tests/xianqin-engine.golden.test.ts 逆向回放校验还原 sha256）。
const VENDOR_FILES = [
  { name: "yanqinConst.js", source: "components/yanqin/yanqinConst.js", ops: [] },
  { name: "yanqinData.js", source: "components/yanqin/yanqinData.js", ops: [] },
  { name: "yanqinEngine.js", source: "components/yanqin/yanqinEngine.js", ops: [] },
  { name: "chaiziEngine.js", source: "components/yanqin/chaiziEngine.js", ops: [] },
  { name: "xiuyaoEngine.js", source: "components/yanqin/xiuyaoEngine.js", ops: [] },
  { name: "yanqinSchools.js", source: "components/yanqin/yanqinSchools.js", ops: [] },
  {
    name: "yanqinStore.js", source: "components/yanqin/yanqinStore.js",
    ops: [
      {
        op: "sub",
        from: "import { safeJsonParseFromStorage, safeJsonStringifyToStorage } from '../../utils/safeStorage';",
        to: "import { safeJsonParseFromStorage, safeJsonStringifyToStorage } from './safeStorage.js';",
        count: 1,
      },
    ],
  },
  {
    name: "yanqinSnapshot.js", source: "components/yanqin/yanqinSnapshot.js",
    ops: [
      { op: "sub", from: "from '../../utils/lunarDomainGuard'", to: "from './lunarDomainGuard'", count: 1 },
    ],
  },
  { name: "lunarDomainGuard.js", source: "utils/lunarDomainGuard.js", ops: [] },
];

const occurrences = (text, needle) => {
  if (!needle) return 0;
  let n = 0;
  let at = text.indexOf(needle);
  while (at >= 0) { n += 1; at = text.indexOf(needle, at + needle.length); }
  return n;
};

function applyOps(originalText, ops, label) {
  let text = originalText;
  ops.forEach((op, i) => {
    if (op.op === "sub") {
      const n = occurrences(text, op.from);
      if (n !== op.count) {
        throw new Error(`${label} op#${i} sub 期望 ${op.count} 处 ${JSON.stringify(op.from)}，实得 ${n}`);
      }
      text = text.split(op.from).join(op.to);
    } else {
      throw new Error(`${label} op#${i} 未知 op ${op.op}`);
    }
  });
  return text;
}

function mainWrite() {
  fs.mkdirSync(OUT_DIR, { recursive: true });
  const files = {};
  for (const entry of VENDOR_FILES) {
    const originalBytes = fs.readFileSync(path.join(SRC, entry.source.split("/").join(path.sep)));
    const originalSha = sha256(originalBytes);
    const body = applyOps(originalBytes.toString("utf8"), entry.ops, entry.name);
    const vendoredBytes = Buffer.from(body, "utf8");
    fs.writeFileSync(path.join(OUT_DIR, entry.name), vendoredBytes);
    files[entry.name] = {
      source: entry.source,
      originalSha256: originalSha,
      vendoredSha256: sha256(vendoredBytes),
      normalizations: entry.ops.map((op) => ({ op: "sub", from: op.from, to: op.to, count: op.count })),
    };
  }
  return files;
}

// ─────────────────────────── ② 原版金标（esbuild 直执行未改动原版） ───────────────────────────
async function bundleOriginal(entrySource, resolveDir, entryName) {
  const bundle = await esbuild.build({
    stdin: { contents: entrySource, resolveDir, sourcefile: entryName, loader: "js" },
    bundle: true, write: false, platform: "node", format: "cjs", target: "node20",
    logLevel: "warning",
  });
  const outPath = path.join(resolveDir, `__${entryName}.cjs`);
  const mod = new Module(outPath);
  mod.filename = outPath;
  mod.paths = module.paths;
  mod._compile(bundle.outputFiles[0].text, outPath);
  return mod.exports;
}

function loadOriginals() {
  return bundleOriginal(
    `import * as E from "./yanqinEngine.js";
import * as C from "./chaiziEngine.js";
import * as X from "./xiuyaoEngine.js";
import * as S from "./yanqinSchools.js";
import * as K from "./yanqinConst.js";
import * as D from "./yanqinData.js";
module.exports = { E, C, X, S, K, D };`,
    YQ_DIR, "yanqinOriginal",
  );
}

// ─────────────────────────── ③ 日期域（≥300 组：1582 切换 / BC / 1900–2100） ───────────────────────────
function lcg(seed) {
  let s = seed >>> 0;
  return () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; };
}

const astroYear = (y) => (y < 0 ? y + 1 : y);
const isGregorianDate = (y, m, d) => y > 1582 || (y === 1582 && (m > 10 || (m === 10 && d >= 15)));
const isLeap = (y) => {
  const ay = astroYear(y);
  if (isGregorianDate(y, 3, 1)) return (ay % 4 === 0 && ay % 100 !== 0) || ay % 400 === 0;
  return ay % 4 === 0;
};
const MONTH_LEN = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
function daysInMonth(y, m) {
  if (m === 2) return isLeap(y) ? 29 : 28;
  return MONTH_LEN[m - 1];
}

// 固定锚点：原版 golden 全部锚日 + 1582 儒略/格里切换 + BC/JDN 边界 + 闰年边界。
const SPECIAL_DATES = [
  [1996, 1, 28], [2002, 2, 10], [1996, 2, 17], [1996, 4, 3], [1996, 6, 27], [1996, 6, 29],
  [2008, 1, 1], [2008, 2, 10], [1984, 7, 29], [2026, 6, 30], [2026, 9, 14], [2000, 2, 29],
  [1900, 1, 1], [1901, 3, 1], [1899, 12, 31], [1900, 2, 28], [2099, 12, 31], [2100, 2, 28],
  [1583, 1, 1], [1582, 1, 1], [1582, 10, 3], [1582, 10, 4], [1582, 10, 15], [1582, 12, 31],
  [1500, 3, 1], [1400, 2, 28], [1300, 6, 15], [1000, 1, 1], [800, 2, 29], [600, 3, 1],
  [400, 2, 29], [100, 2, 28], [100, 3, 1], [50, 6, 1],
  [1, 1, 1], [1, 12, 31], [-1, 1, 1], [-1, 12, 31], [-100, 6, 15], [-1000, 3, 1],
  [-4712, 1, 1], [-12026, 7, 19], [-12026, 7, 20], [-12025, 2, 26],
];

function makeDateList() {
  const r1 = lcg(0x5eed2008);
  const modern = [];
  for (let i = 0; i < 200; i += 1) {
    const y = 1900 + Math.floor(r1() * 201);       // 1900..2100
    const m = 1 + Math.floor(r1() * 12);
    const d = 1 + Math.floor(r1() * daysInMonth(y, m));
    modern.push([y, m, d]);
  }
  const r2 = lcg(0x5eed1582);
  const ancient = [];
  for (let i = 0; i < 40; i += 1) {                 // 公元前 12000..前 1（显示年无 0 年）
    const y = -(1 + Math.floor(r2() * 12000));
    const m = 1 + Math.floor(r2() * 12);
    const d = 1 + Math.floor(r2() * daysInMonth(y, m));
    ancient.push([y, m, d]);
  }
  for (let i = 0; i < 40; i += 1) {                 // 公元 1..1582（儒略域）
    const y = 1 + Math.floor(r2() * 1582);
    const m = 1 + Math.floor(r2() * 12);
    const d = 1 + Math.floor(r2() * daysInMonth(y, m));
    ancient.push([y, m, d]);
  }
  return { modern, ancient, special: SPECIAL_DATES.slice() };
}

const HOUR_BRANCHES = [0, 2, 6, 9, 11];

function buildDateCases(E, K) {
  const lists = makeDateList();
  const all = [];
  lists.special.forEach((d) => all.push(d));
  lists.modern.forEach((d) => all.push(d));
  lists.ancient.forEach((d) => all.push(d));
  const cases = [];
  all.forEach(([y, m, d], i) => {
    const lunarMonth = 1 + ((i * 5 + 3) % 12);
    const monthZhiIdx = ((lunarMonth + 1) % 12 + 12) % 12;
    const ganzhi = E.ganzhiOfDay(y, m, d);
    const hours = HOUR_BRANCHES.map((h) => {
      const fq = E.fanQin(y, m, d, h, true);
      const dj = E.daoJiang(y, m, d, h, true);
      return {
        h,
        hourQinTrue: E.hourQin(y, m, d, h, true).name,
        hourQinFalse: E.hourQin(y, m, d, h, false).name,
        fan: fq.fan.name,
        hourMansion: fq.hourMansion.name,
        landBranch: fq.landBranch,
        daoCiJiang: dj.ciJiang.name,
        daoZhuJiang: dj.zhuJiang.name,
        huoYaoFanqin: E.huoYao(y, m, d, h, 'fanqin').name,
        huoYaoFanqin2: E.huoYao(y, m, d, h, 'fanqin2').name,
      };
    });
    const castOn = E.castQinChart(y, m, d, 6, { useXun: true, huoYaoVariant: 'fanqin' });
    const castOff = E.castQinChart(y, m, d, 6, { useXun: false, huoYaoVariant: 'off' });
    cases.push({
      y, m, d, lunarMonth, monthZhiIdx,
      dayNumber: E.dayNumber(y, m, d),
      ganzhi,
      dayQinIdx: E.mansionIdxOfDay(y, m, d),
      dayQin: E.mansionOfDay(y, m, d).name,
      yuanJiang: E.yuanJiangOfDay(y, m, d),
      yearQin: E.yearQin(y).name,
      monthQinA: E.monthQin(y, lunarMonth, 'A').name,
      monthQinB: E.monthQin(y, lunarMonth, 'B').name,
      hourZiStartTrue: K.mansionByIdx(E.hourZiStartIdx(y, m, d, true)).name,
      hourZiStartFalse: K.mansionByIdx(E.hourZiStartIdx(y, m, d, false)).name,
      hours,
      castOn: {
        ganzhi: castOn.ganzhi, yuan: castOn.yuan, jiang: castOn.jiang,
        ziStart: castOn.ziStart.name, weekday: castOn.weekday,
        yearQin: castOn.yearQin.name, dayQin: castOn.dayQin.name, hourQin: castOn.hourQin.name,
        fanQin: castOn.fanQin.name,
        daoZhuJiang: castOn.daoJiang.zhuJiang.name, daoCiJiang: castOn.daoJiang.ciJiang.name,
        huoYao: castOn.huoYao.name,
      },
      castOff: {
        ganzhi: castOff.ganzhi, yuan: castOff.yuan, jiang: castOff.jiang,
        ziStart: castOff.ziStart.name, weekday: castOff.weekday,
        yearQin: castOff.yearQin.name, dayQin: castOff.dayQin.name, hourQin: castOff.hourQin.name,
        fanQin: castOff.fanQin.name,
        daoZhuJiang: castOff.daoJiang.zhuJiang.name, daoCiJiang: castOff.daoJiang.ciJiang.name,
        huoYao: castOff.huoYao,
      },
      toutai: E.toutaiDu(lunarMonth, 6),
      huangHeiDao: E.huangHeiDaoOfDay(y, m, d, monthZhiIdx),
      jianChu: E.jianChuOfDay(y, m, d, monthZhiIdx),
    });
  });
  return { cases, counts: { modern: lists.modern.length, ancient: lists.ancient.length, special: lists.special.length } };
}

// ─────────────────────────── ④ 派生表（日期无关） ───────────────────────────
function buildTables(E, K) {
  const hourZiBase = [];
  K.YAO_CYCLE.forEach((yao) => {
    for (let yuan = 1; yuan <= 7; yuan += 1) {
      const idx = E.hourZiBaseIdx(yao, yuan);
      hourZiBase.push({ yao, yuan, idx, name: K.mansionByIdx(idx).name });
    }
  });
  const monthQin = K.YAO_CYCLE.map((yao) => {
    let year = null;
    for (let y = 1900; y < 2100; y += 1) { if (E.yearQin(y).yao === yao) { year = y; break; } }
    if (year === null) throw new Error(`找不到年禽曜=${yao} 的年份`);
    return {
      yao, sampleYear: year,
      verseA: Array.from({ length: 12 }, (_, i) => E.monthQin(year, i + 1, 'A').name),
      verseB: Array.from({ length: 12 }, (_, i) => E.monthQin(year, i + 1, 'B').name),
    };
  });
  const toutai = [];
  for (let lm = 1; lm <= 12; lm += 1) {
    const row = { lunarMonth: lm, birds: [] };
    for (let h = 0; h < 12; h += 1) row.birds.push(E.toutaiDu(lm, h));
    toutai.push(row);
  }
  const huangHeiDao = [];
  const jianChu = [];
  for (let mz = 0; mz < 12; mz += 1) {
    const hdRow = { monthZhiIdx: mz, cells: [] };
    const jcRow = { monthZhiIdx: mz, cells: [] };
    for (let dz = 0; dz < 12; dz += 1) {
      hdRow.cells.push(E.huangHeiDao(mz, dz));
      jcRow.cells.push(E.jianChu(mz, dz));
    }
    huangHeiDao.push(hdRow);
    jianChu.push(jcRow);
  }
  const WUXING5 = ['木', '火', '土', '金', '水'];
  const qinKe = [];
  WUXING5.forEach((a) => {
    const row = { a, cells: [] };
    WUXING5.forEach((b) => row.cells.push(E.qinKeByWuxing(a, b)));
    qinKe.push(row);
  });
  const qinKeYao = [];
  K.YAO_CYCLE.forEach((a) => {
    const row = { a, cells: [] };
    K.YAO_CYCLE.forEach((b) => row.cells.push(E.qinKeJudge(a, b)));
    qinKeYao.push(row);
  });
  const wuxing = K.MANSIONS.map((m0) => ({
    name: m0.name, std: E.wuxingOfMansion(m0), wangfu: E.wuxingOfMansion(m0, 'wangfu'),
  }));
  const shenStar = [];
  K.MANSIONS.forEach((m0) => {
    const row = { mingHead: m0.name[0], stars: [] };
    for (let b = 0; b < 12; b += 1) row.stars.push(E.shenStarFromMingStar(m0.name[0], b).name);
    shenStar.push(row);
  });
  // 讹字归一（原版 crossCheck golden 全集 + 边界）
  const NORMALIZE_CASES = [
    ['氐土骆', '氐土貉'], ['氐土络', '氐土貉'], ['氏土狢', '氐土貉'],
    ['牛金羊', '牛金牛'], ['昂日鸡', '昴日鸡'], ['毕月鸟', '毕月乌'],
    ['枊土獐', '柳土獐'], ['栁土獐', '柳土獐'], ['嘴火猴', '觜火猴'],
    ['井木豻', '井木犴'], ['井木干', '井木犴'], ['斗木蟹', '斗木獬'],
    ['壁水㺄', '壁水貐'], ['壁水狳', '壁水貐'], ['房日兎', '房日兔'], ['翌火蛇', '翼火蛇'],
    ['鬼金羊', '鬼金羊'], ['角木蛟', '角木蛟'], ['虚', '虚日鼠'], ['虛', '虚日鼠'],
    ['昂', '昴日鸡'], ['无此宿', null], ['', null], [null, null], [' 角木蛟 ', '角木蛟'],
  ];
  const normalizeMansion = NORMALIZE_CASES.map(([raw, want]) => {
    const got = K.normalizeMansion(raw);
    return { raw, want, got: got ? { idx: got.idx, name: got.name } : null };
  });
  const ziweiByPos = [];
  for (let pos = -25; pos <= 25; pos += 1) ziweiByPos.push({ pos, ...K.ziweiByPos(pos) });
  return {
    hourZiBase, monthQin, toutai, huangHeiDao, jianChu, qinKe, qinKeYao, wuxing, shenStar,
    normalizeMansion, ziweiByPos,
    dingjuRiqin: E.dingjuRiqin(),
    dingjuYueqinA: E.dingjuYueqin('A'),
    dingjuYueqinB: E.dingjuYueqin('B'),
    dingjuNianqin: E.dingjuNianqin(1864, 2043),
    season: K.MANSIONS.map((m0) => ({ head: m0.name[0], season: E.seasonOfMansionHead(m0.name[0]) })),
  };
}

// ─────────────────────────── ⑤ 拆字 / 宿曜 / 流派 / 数据面 ───────────────────────────
function buildChaizi(C) {
  const nums = [1, 8, 28, 29, 56, 57];
  const seqs = [
    ['土', '木', '金', '火'],                 // 木字（原版 crossCheck 例）
    ['木'],
    ['金', '水', '火', '土', '木', '金', '水', '木'],
    [],
  ];
  const cases = [];
  nums.forEach((num) => {
    seqs.forEach((yaos, si) => {
      const r = C.chaiziChart(num, yaos);
      cases.push({
        num, seq: si, yaos,
        yuXing: r.yuXing.name,
        liuXing: r.liuXing.map((x) => x.name),
        zhuXing: r.zhuXing.name,
      });
    });
  });
  return { strokeToYao: C.STROKE_TO_YAO, strokeLabels: C.STROKE_LABELS, bamen: C.BAMEN, cases };
}

function buildXiuyao(X) {
  const sanjiu = X.XIUYAO_27.map((h) => ({ head: h, ...X.sanjiu(h) }));
  const xiangXingBi = [];
  X.XIUYAO_27.forEach((a) => {
    X.XIUYAO_27.forEach((b) => {
      const r = X.xiangXing(a, b);
      xiangXingBi.push({ a, b, distance: r.distance, key: r.key, meaning: r.meaning });
    });
  });
  return { list27: X.XIUYAO_27, sanjiu, xiangXing: xiangXingBi, meaning: X.XIANGXING_MEANING, benmingNote: X.BENMING_XIU_NOTE };
}

function buildSchools(S) {
  const presets = {};
  Object.keys(S.YANQIN_PRESETS).forEach((k) => { presets[k] = S.applyPreset(k); });
  const setOptionSamples = [];
  ['woBi', 'xunOffset', 'monthVerse', 'huoYaoVariant', 'sansuo', 'qinWuxing'].forEach((key) => {
    S.YANQIN_OPTION_META.find((o) => o.key === key).options.forEach((opt) => {
      setOptionSamples.push({
        key, value: opt.value,
        fromPreset: S.setOption(S.applyPreset('chibenli'), key, opt.value),
      });
    });
  });
  const resolveWoBi = ['fan', 'shi', 'daoWo', '__unknown__'].map((w) => ({ w, out: S.resolveWoBi({ woBi: w }) }));
  return {
    defaults: S.DEFAULT_YANQIN_SETTINGS,
    presets,
    presetGroups: S.PRESET_GROUPS,
    optionMeta: S.YANQIN_OPTION_META,
    schoolOptions: S.YANQIN_SCHOOL_OPTIONS,
    setOptionSamples,
    resolveWoBi,
  };
}

function buildData(D) {
  return {
    zhiriHeads: D.ZHIRI_JIXIONG.map((x) => ({ head: x.head, nature: x.nature, yi: x.yi, ji: x.ji })),
    zhiriCount: D.ZHIRI_JIXIONG.length,
    sishiCols: D.SISHI_COLS,
    sishi: D.SISHI_YIJI,
    suoboPositions: D.SUOBO_POSITIONS,
    suoboKeys: Object.keys(D.SUOBO_DETAIL),
    qizhengChangsheng: D.QIZHENG_CHANGSHENG,
    tundanGe: D.TUNDAN_GE,
    tundanJue12Zhi: D.TUNDAN_JUE_12ZHI,
    thirtysixXihao: D.THIRTYSIX_XIHAO,
    fenleiKeys: D.FENLEI_ZHAN.map((x) => x.key),
    keyingKeys: Object.keys(D.KEYING_MIAOJUE),
    keyingPending: D.KEYING_PENDING,
    zhanduanZongze: D.ZHANDUAN_ZONGZE,
    anjinNote: D.ANJIN_FUDUAN_NOTE,
    liuEQin: D.LIU_E_QIN_CANDIDATE,
  };
}

// ─────────────────────────── ⑥ 面板样例（面板测试用的真值） ───────────────────────────
function buildPanelSamples(E, K, D, lunarMod) {
  const out = {};
  const samples = [
    { key: 's20080101-1230', y: 2008, m: 1, d: 1, hour: 12 },
    { key: 's20080101-2330', y: 2008, m: 1, d: 1, hour: 23 },
    { key: 's19840729-0800', y: 1984, m: 7, d: 29, hour: 8 },
  ];
  samples.forEach((s) => {
    const hourBranch = Math.floor((((s.hour + 1) % 24) / 2));
    const lunar = lunarMod.solarToLunar(s.y, s.m, s.d); // { year, month }（lunar-javascript 同式）
    // 原版面口径：mod(|lunar.getMonth()| - 1, 12) + 1（闰月 lunar-js 返回负月）。
    const lunarMonth = ((Math.abs(lunar.month) - 1) % 12 + 12) % 12 + 1;
    const cast = E.castQinChart(s.y, s.m, s.d, hourBranch, { useXun: true, huoYaoVariant: 'off' });
    const di = D.ZHIRI_JIXIONG.find((x) => x.head === cast.dayQin.name[0]);
    out[s.key] = {
      y: s.y, m: s.m, d: s.d, hour: s.hour, hourBranch,
      lunarYear: lunar.year, lunarMonth,
      ganzhi: cast.ganzhi, yuan: cast.yuan, jiang: cast.jiang, weekday: cast.weekday,
      yearQin: cast.yearQin.name,
      monthQin: E.monthQin(s.y, lunarMonth, 'A').name,
      dayQin: cast.dayQin.name,
      hourQin: cast.hourQin.name,
      fanQin: cast.fanQin.name,
      daoZhuJiang: cast.daoJiang.zhuJiang.name,
      daoCiJiang: cast.daoJiang.ciJiang.name,
      huoYao: cast.huoYao,
      toutai: E.toutaiDu(lunarMonth, hourBranch),
      zhiriNature: di ? di.nature : null,
      zhiriVerseContains: di ? di.verse.slice(0, 6) : null,
      keying: D.KEYING_MIAOJUE[cast.dayQin.name[0]] || null,
      season: E.seasonOfMansionHead(cast.dayQin.name[0]),
      suobo: (() => {
        const cs = D.QIZHENG_CHANGSHENG[cast.dayQin.yao];
        const pos = D.SUOBO_POSITIONS[(((hourBranch - K.DIZHI_TO_IDX[cs]) % 12) + 12) % 12];
        return { pos, tone: D.SUOBO_DETAIL[pos].tone };
      })(),
      // 我彼（池本理默认：翻禽=我/倒将=彼）
      ke: (() => {
        const me = cast.fanQin; const they = cast.daoJiang.zhuJiang;
        return E.qinKeByWuxing(
          E.wuxingOfMansion(me), E.wuxingOfMansion(they),
        );
      })(),
    };
  });
  return out;
}

function lunarBridge() {
  const lunarJs = require(path.join(repoRoot, "web", "node_modules", "lunar-javascript"));
  const { Solar } = lunarJs;
  return {
    solarToLunar(y, m, d) {
      const l = Solar.fromYmd(y, m, d).getLunar();
      return { year: l.getYear(), month: l.getMonth() };
    },
  };
}

async function main() {
  const files = mainWrite();
  const { E, C, X, S, K, D } = await loadOriginals();
  const { cases, counts } = buildDateCases(E, K);
  const fixture = {
    meta: {
      basis: "原版 components/yanqin/*.js 与 utils/lunarDomainGuard.js 经 esbuild 未改动直执行（见 scripts/generate-yanqin-oracle.cjs）",
      originalRoot: "Horosa-Web-App-comprehensively-improved-Windows/local/workspace/Horosa-Web-55c75c5b088252fbd718afeffa6d5bcb59254a0c/astrostudyui/src",
      generatedBy: "scripts/generate-yanqin-oracle.cjs",
      files,
      counts: {
        dateCases: cases.length,
        modern: counts.modern,
        ancient: counts.ancient,
        special: counts.special,
        hoursPerCase: HOUR_BRANCHES.length,
      },
    },
    const: {
      mansions: K.MANSIONS.map((m0) => ({ idx: m0.idx, name: m0.name, yao: m0.yao, animal: m0.animal, quad: m0.quad })),
      yaoCycle: K.YAO_CYCLE,
      yaoToWuxing: K.YAO_TO_WUXING,
      yaoToWeekday: K.YAO_TO_WEEKDAY,
      weekdayToYao: K.WEEKDAY_TO_YAO,
      yaoOrder: K.YAO_ORDER,
      wuxingKe: K.WUXING_KE,
      wuxingSheng: K.WUXING_SHENG,
      sijiWang: K.SIJI_WANG,
      qiyuanJiaziStart: K.QIYUAN_JIAZI_START,
      qiyuanSijiangStart: K.QIYUAN_SIJIANG_START,
      rRing: K.R_RING,
      monthQinStartByYao: K.MONTHQIN_START_BY_YAO,
      monthQinStartByYaoB: K.MONTHQIN_START_BY_YAO_B,
      huoyaoStartByYao: K.HUOYAO_START_BY_YAO,
      fanhuoyaoStartByYao: K.FANHUOYAO_START_BY_YAO,
      hesPairs: K.HESU_PAIRS,
      toutaiBirds: K.TOUTAI_BIRDS,
      thirtysixQin: K.THIRTYSIX_QIN,
      yanqin12gongZiwei: K.YANQIN_12GONG_ZIWEI,
      huangdao12shen: K.HUANGDAO_12SHEN,
      jianchu12: K.JIANCHU_12,
      wangfuWuxing: K.WANGFU_WUXING,
    },
    dateCases: cases,
    tables: buildTables(E, K),
    chaizi: buildChaizi(C),
    xiuyao: buildXiuyao(X),
    schools: buildSchools(S),
    data: buildData(D),
    panelSamples: buildPanelSamples(E, K, D, lunarBridge()),
  };
  fs.mkdirSync(path.dirname(FIXTURE), { recursive: true });
  fs.writeFileSync(FIXTURE, JSON.stringify(fixture, null, 1));
  console.log(`[yanqin-oracle] vendored ${Object.keys(files).length} files → ${OUT_DIR}`);
  console.log(`[yanqin-oracle] ${cases.length} date cases (modern ${counts.modern} / ancient ${counts.ancient} / special ${counts.special}) → ${FIXTURE}`);
}

main().catch((err) => { console.error(err); process.exit(1); });
