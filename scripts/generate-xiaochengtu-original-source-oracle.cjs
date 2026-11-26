// 小成图 · 独立执行【未改动的】原版星阙 Windows 内核，冻结金标夹具，并按同一份字节派生移动端副本。
//
//   - 执行对象：`astrostudyui/src/components/xiaochengtu/core/{xiaochengtuQiGua,xiaochengtuPan,xiaochengtuConst}.js`
//     原文件本身一字不改，经 esbuild 打包后在本进程内执行（`utils/helper` 以原函数体同构垫片接入：
//     原 GuaConst 只用到 littleEndian/randomNum 两个纯函数，与卦象计算无关）。
//   - 移动端副本：正文 = 原文件字节（CRLF 原样保留），仅在正文前加"来源 + 原文件 sha256 + 正文 sha256"
//     文件头；正文内只归一化 import 路径（'../../gua/GuaConst' → '../liuyao/GuaConst.js'、
//     './xiaochengtuConst' → './xiaochengtuConst.js'），其余逐字节不动。
//   - 夹具：web/tests/fixtures/xiaochengtu-original-source-oracle.json
//
// 运行：node scripts/generate-xiaochengtu-original-source-oracle.cjs
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const Module = require("module");
const esbuild = require("../web/node_modules/esbuild");

const SOURCE_ROOT = path.join(
  process.env.USERPROFILE,
  "Desktop",
  "Horosa",
  "Horosa-Web-App-comprehensively-improved-Windows",
  "local",
  "workspace",
  "Horosa-Web-55c75c5b088252fbd718afeffa6d5bcb59254a0c",
  "astrostudyui",
  "src",
  "components",
);
const CORE_DIR = path.join(SOURCE_ROOT, "xiaochengtu", "core");
const WEB_DIR = path.join(__dirname, "..", "web");
const MOBILE_DIR = path.join(WEB_DIR, "src", "platform", "xiaochengtu");

const VENDORED = [
  {
    name: "xiaochengtuQiGua.js",
    relPath: "xiaochengtu/core/xiaochengtuQiGua.js",
    replacements: [
      ["import { Gua8, Gua64 } from '../../gua/GuaConst';", "import { Gua8, Gua64 } from '../liuyao/GuaConst.js';"],
      ["import { TIAN_DI_SHU_GUA, XIAN_TIAN_GUA } from './xiaochengtuConst';",
        "import { TIAN_DI_SHU_GUA, XIAN_TIAN_GUA } from './xiaochengtuConst.js';"],
    ],
    imports: "'../../gua/GuaConst' → '../liuyao/GuaConst.js'（六爻平台内已逐字节校对的同源副本）；'./xiaochengtuConst' → './xiaochengtuConst.js'",
  },
  {
    name: "xiaochengtuPan.js",
    relPath: "xiaochengtu/core/xiaochengtuPan.js",
    replacements: [["from './xiaochengtuConst';", "from './xiaochengtuConst.js';"]],
    imports: "'./xiaochengtuConst' → './xiaochengtuConst.js'",
  },
  {
    name: "xiaochengtuConst.js",
    relPath: "xiaochengtu/core/xiaochengtuConst.js",
    replacements: [],
    imports: "无",
  },
];

const sha = (v) => crypto.createHash("sha256").update(v).digest("hex");
const shaOfPayload = (v) => sha(canonical(v));

const canonical = (value) => {
  const seen = new WeakSet();
  const walk = (v) => {
    if (v === null || typeof v !== "object") return v;
    if (seen.has(v)) return "[circular]";
    seen.add(v);
    if (Array.isArray(v)) return v.map(walk);
    const out = {};
    for (const key of Object.keys(v).sort()) out[key] = walk(v[key]);
    return out;
  };
  return JSON.stringify(walk(value));
};
const roundTrip = (v) => JSON.parse(JSON.stringify(v));

// ── 1. 读原版字节 → 归一化 import → 写移动端副本 ─────────
const originalFiles = {};
const vendoredFiles = {};
const normalizedBodies = {};

for (const file of VENDORED) {
  const sourcePath = path.join(SOURCE_ROOT, file.relPath);
  const bytes = fs.readFileSync(sourcePath);
  const originalHash = sha(bytes);
  originalFiles[file.name] = originalHash;

  let body = bytes.toString("utf8");
  for (const [from, to] of file.replacements) {
    const first = body.indexOf(from);
    if (first < 0) throw Error(`${file.name}: 找不到待归一化 import: ${from}`);
    if (body.indexOf(from, first + 1) >= 0) throw Error(`${file.name}: import 出现多次，替换不安全: ${from}`);
    body = body.slice(0, first) + to + body.slice(first + from.length);
  }
  const bodyBytes = Buffer.from(body, "utf8");
  const bodyHash = sha(bodyBytes);
  normalizedBodies[file.name] = bodyBytes;

  const header =
    `// ─── vendored · 原版逐字节复制（仅 import 路径/模块格式归一化） ───\n` +
    `// 来源: astrostudyui/src/components/${file.relPath}\n` +
    `// 原文件 sha256: ${originalHash}\n` +
    `// 本文件正文 sha256: ${bodyHash}\n` +
    `// import 归一化: ${file.imports}\n` +
    `// 模块格式: 原样 ESM\n` +
    `// @vendored-body-below\n`;
  fs.mkdirSync(MOBILE_DIR, { recursive: true });
  fs.writeFileSync(path.join(MOBILE_DIR, file.name), Buffer.concat([Buffer.from(header, "utf8"), bodyBytes]));

  vendoredFiles[file.name] = {
    source: `astrostudyui/src/components/${file.relPath}`,
    relPath: file.relPath,
    original: originalHash,
    body: bodyHash,
    imports: file.imports,
  };
}

// 依赖：原版 components/gua/GuaConst.js。移动端不另存副本，直接复用六爻平台内已逐字节校对的副本。
const guaSourceBytes = fs.readFileSync(path.join(SOURCE_ROOT, "gua", "GuaConst.js"));
const GUA_DEP = {
  "GuaConst.js": {
    sourceName: "gua/GuaConst.js",
    relPath: "gua/GuaConst.js",
    mobilePath: "src/platform/liuyao/GuaConst.js",
    original: sha(guaSourceBytes),
    normalized: sha(Buffer.from(guaSourceBytes.toString("utf8").replace("'../../utils/helper'", "'./helper.js'"), "utf8")),
    note: "原版依赖 components/gua/GuaConst.js（Gua8/Gua64 表）；移动端由六爻平台 vendored 副本提供，归一化 sha 与六爻 oracle 登记一致。",
  },
};

// ── 2. esbuild 执行【未改动的】原版内核 ───────────────────
const helperShim = `
export function littleEndian(bits){let n=0;for(let i=0;i<bits.length;i++){let v=bits[i];if(v<0){return -1;}n=n|(v<<i);}return n;}
export function randomStr(len){const txt=['a','b','c','d','e','f','g','h','i','j','k','l','m','n','o','p','q','r','s','t','u','v','w','x','y','z','_0','_1','_2','_3','_4','_5','_6','_7','_8','_9'];let length=len?len:8;const res=[];for(let i=0;i<length;i++){let idx=Math.floor(Math.random()*1000)%txt.length;res.push(txt[idx]);}return res.join('');}
export function randomNum(exp){let expn=exp>0?exp:4;let p=Math.pow(10,expn);return Math.floor(Math.random()*p);}
export function formatDate(dt){return '';}
`;
const plugin = {
  name: "xiaochengtu-helper-shim",
  setup(build) {
    build.onResolve({ filter: /utils\/helper$/ }, () => ({ path: "helper-shim", namespace: "xct" }));
    build.onLoad({ filter: /.*/, namespace: "xct" }, () => ({ contents: helperShim, loader: "js" }));
  },
};

const GUA8 = ["乾", "兑", "离", "震", "巽", "坎", "艮", "坤"];
const DONG_SETS = [[], [1], [6], [1, 3, 6], [2, 5], [1, 2, 3, 4, 5, 6]];
const GONGS = [1, 2, 3, 4, 6, 7, 8, 9];

async function main() {
  const entry = `import * as QG from "./xiaochengtuQiGua.js";
import * as PAN from "./xiaochengtuPan.js";
import * as CONST from "./xiaochengtuConst.js";
module.exports = { QG, PAN, CONST };`;
  const bundle = await esbuild.build({
    stdin: { contents: entry, resolveDir: CORE_DIR, sourcefile: "original-xiaochengtu-core.js", loader: "js" },
    bundle: true,
    write: false,
    platform: "node",
    format: "cjs",
    target: "node20",
    plugins: [plugin],
  });
  const oraclePath = path.join(CORE_DIR, "__xiaochengtu_oracle.cjs");
  const mod = new Module(oraclePath);
  mod.filename = oraclePath;
  mod.paths = module.paths;
  mod._compile(bundle.outputFiles[0].text, oraclePath);
  const { QG, PAN, CONST } = mod.exports;

  for (const name of ["qiGuaManual", "qiGuaByNumbers", "qiGuaByStock", "qiGuaByDaYan", "qiGuaByYaoQian"]) {
    if (typeof QG[name] !== "function") throw Error(`原版缺导出 ${name}`);
  }
  for (const name of ["buildPan", "zhengTui", "pangTui", "tuiDao", "shuZhan", "siXiang", "yingQiTui", "klineYongGong"]) {
    if (typeof PAN[name] !== "function") throw Error(`原版缺导出 ${name}`);
  }

  // ── 用例收集器 ──────────────────────────────────────────
  const qigua = [];
  const derivation = [];
  const siXiangRows = [];
  let fullQuota = 24;
  const pushQi = (id, method, input, result, { full = false } = {}) => {
    const payload = result === null ? null : roundTrip(result);
    const record = { id, method, input, sha: shaOfPayload(payload) };
    if (full && fullQuota > 0 && payload !== null) { fullQuota -= 1; record.expected = payload; }
    else if (payload === null) record.expected = null;
    qigua.push(record);
    return record;
  };

  // ① 手动本卦(卦名上下 + 动爻):64 组合 × 6 组动爻
  GUA8.forEach((up) => GUA8.forEach((lo) => DONG_SETS.forEach((dongYaos, di) => {
    const input = { up, lo, dongYaos };
    pushQi(`manual-${up}${lo}-d${di}`, "manual", input, QG.qiGuaManual(input), { full: di === 5 && up === "乾" });
  })));

  // ② 大衍蓍草:种子派生 + 手录六爻
  const HAND_COUNTS = [
    [6, 6, 6, 6, 6, 6], [7, 7, 7, 7, 7, 7], [8, 8, 8, 8, 8, 8], [9, 9, 9, 9, 9, 9],
    [9, 7, 8, 6, 7, 8], [6, 9, 7, 8, 8, 7], [6, 8, 6, 8, 6, 8], [9, 9, 6, 6, 7, 8],
    [7, 6, 8, 9, 7, 6], [8, 7, 9, 6, 8, 7], [9, 6, 9, 6, 9, 6], [6, 9, 6, 9, 6, 9],
  ];
  for (let seed = 1; seed <= 60; seed += 1) {
    const input = { seed };
    pushQi(`dayan-seed${seed}`, "dayan", input, QG.qiGuaByDaYan(input), { full: seed === 46 });
  }
  HAND_COUNTS.forEach((manualCounts, i) => {
    const input = { manualCounts };
    pushQi(`dayan-hand${i}`, "dayan", input, QG.qiGuaByDaYan(input), { full: i === 0 });
  });
  [{ manualCounts: [1, 2, 3] }, { manualCounts: [5, 5] }, { manualCounts: [6, 7, 8, 9, 7] }].forEach((input, i) => {
    const seeded = { ...input, seed: 3 };
    pushQi(`dayan-bad${i}`, "dayan", seeded, QG.qiGuaByDaYan(seeded));
  });

  // ③ 摇钱三变:种子派生 + 手录六爻
  for (let seed = 1; seed <= 40; seed += 1) {
    const input = { seed };
    pushQi(`yaoqian-seed${seed}`, "yaoqian", input, QG.qiGuaByYaoQian(input), { full: seed === 11 });
  }
  HAND_COUNTS.forEach((manualCounts, i) => {
    const input = { manualCounts };
    pushQi(`yaoqian-hand${i}`, "yaoqian", input, QG.qiGuaByYaoQian(input), { full: i === 3 });
  });
  [{ manualCounts: [5, 5] }, { manualCounts: [6, 6] }].forEach((input, i) => {
    const seeded = { ...input, seed: 7 };
    pushQi(`yaoqian-bad${i}`, "yaoqian", seeded, QG.qiGuaByYaoQian(seeded));
  });

  // ④ 两数配卦:天地数 / 先天数 两流派，12×12 全对
  const NUMS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];
  ["tiandi", "xiantian"].forEach((qiguaShu) => {
    NUMS.forEach((upNum) => NUMS.forEach((loNum) => {
      const input = { upNum, loNum, qiguaShu };
      pushQi(`number-${qiguaShu}-${upNum}-${loNum}`, "number", input, QG.qiGuaByNumbers(input),
        { full: upNum === 3 && loNum === 8 });
    }));
    DONG_SETS.slice(1, 3).forEach((dongYaos, di) => {
      const input = { upNum: 25, loNum: 17, qiguaShu, dongYaos };
      pushQi(`number-${qiguaShu}-dong${di}`, "number", input, QG.qiGuaByNumbers(input));
    });
    [0, -3, "x", null, 99].forEach((upNum, i) => {
      const input = { upNum, loNum: 3 };
      pushQi(`number-${qiguaShu}-bad${i}`, "number", input, QG.qiGuaByNumbers(input));
    });
  });

  // ⑤ 股价起卦
  const STOCK_PAIRS = [
    ["1563.62", "1571.60"],
    ["11370.400", "11423.500"],
    ["0.0", "0.0"],
    ["10", "10"],
    ["9.99", "1.01"],
    ["100.001", "200.002"],
    ["1.2", "3.4"],
    ["88", "99"],
    ["1234.5", "6789.0"],
    ["7.07", "7.08"],
    ["365.24", "366.25"],
    ["1000", "2000"],
    ["3.14159", "2.71828"],
    ["50.05", "60.06"],
    ["999.999", "111.111"],
    ["12.34", "56.78"],
    ["8.8", "9.9"],
    ["777.777", "888.888"],
    ["2468.10", "1357.90"],
    ["5.5", "55.55"],
  ];
  STOCK_PAIRS.forEach(([open, close], i) => {
    const input = { open, close };
    pushQi(`stock-${i}`, "stock", input, QG.qiGuaByStock(input), { full: i <= 1 });
  });
  [["", "1.0"], ["abc", "1.0"], ["1.0", "xyz"], [null, "1.0"], ["1.0", null], [null, null]].forEach(([open, close], i) => {
    const input = { open, close };
    pushQi(`stock-bad${i}`, "stock", input, QG.qiGuaByStock(input));
  });

  // ── 3. 佈局与推演全链：64 无动爻盘 + 载例盘，每盘八用宫 ──
  const pushPan = (id, method, qiInput, fullFirst = false) => {
    const qi = method === "manual" ? QG.qiGuaManual(qiInput) : QG.qiGuaByStock(qiInput);
    if (!qi) throw Error(`原版为 ${id} 起卦失败`);
    const pan = PAN.buildPan(qi);
    if (!pan) throw Error(`原版为 ${id} 佈局失败`);
    const gongs = GONGS.map((gong) => {
      const zheng = PAN.zhengTui(pan, gong);
      const pang = PAN.pangTui(pan, gong);
      const tui = PAN.tuiDao(pan, gong);
      const shu = PAN.shuZhan(pan, gong);
      const ying = PAN.yingQiTui(pan, gong);
      const payload = roundTrip({ zheng, pang, tui, shu, ying });
      const row = {
        gong,
        text: tui && tui.fuWei ? "伏位不动" : PAN.zhengTuiText(tui),
        sha: shaOfPayload(payload),
      };
      if (fullFirst && gong === GONGS[0]) row.expected = payload;
      return row;
    });
    derivation.push({ id, qiInput: { method, input: qiInput }, tianPan: pan.tianPan, gongs });
  };
  GUA8.forEach((up) => GUA8.forEach((lo) => pushPan(`pan-${up}${lo}`, "manual", { up, lo, dongYaos: [] })));
  pushPan("pan-lvzhijin", "manual", { up: "乾", lo: "兑", dongYaos: [1, 2, 5] }, true);
  pushPan("pan-qianzhidui", "manual", { up: "乾", lo: "乾", dongYaos: [3, 6] }, true);
  pushPan("pan-jiarenzhisun", "manual", { up: "巽", lo: "离", dongYaos: [2, 3, 5] }, true);
  pushPan("pan-kuizhiguimei", "manual", { up: "离", lo: "兑", dongYaos: [6] }, true);
  pushPan("pan-stock1", "stock", { open: "1563.62", close: "1571.60" }, true);
  pushPan("pan-stock2", "stock", { open: "11370.400", close: "11423.500" }, true);

  // ── 4. 四象六十四式 × 两口径 ────────────────────────────
  ["zheng", "yiwen"].forEach((koujing) => {
    GUA8.forEach((up) => GUA8.forEach((lo) => {
      const got = PAN.siXiang(up, lo, koujing);
      const row = { up, lo, koujing, sha: shaOfPayload(roundTrip(got)) };
      if ((up === "乾" && lo === "坤") || (up === "坤" && lo === "乾") || (up === "乾" && lo === "乾")) {
        row.expected = roundTrip(got);
      }
      siXiangRows.push(row);
    }));
  });

  // ── 5. 各判法全表 ───────────────────────────────────────
  const guFa = { fuDu: [], zhangDie: [], sanFen: [], liangFen: [], liangFenZhi: [] };
  [...GUA8, "X"].forEach((gua) => {
    guFa.fuDu.push({ input: gua, expected: roundTrip(PAN.fuDu(gua)) });
    guFa.zhangDie.push({ input: gua, expected: roundTrip(PAN.zhangDie(gua)) });
    guFa.sanFen.push({ input: gua, expected: roundTrip(PAN.sanFen(gua)) });
    guFa.liangFen.push({ input: gua, expected: roundTrip(PAN.liangFen(gua)) });
    guFa.liangFenZhi.push({ input: gua, expected: roundTrip(PAN.liangFenZhi(gua)) });
  });

  const riCandidates = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((shu) => ({
    shu,
    expected: roundTrip(PAN.riCandidates(shu)),
  }));

  const klineYongGongCases = [
    { body: "阳" }, { body: "阳", upper: true }, { body: "阳", lower: true }, { body: "阳", upper: true, lower: true },
    { body: "阴" }, { body: "阴", upper: true }, { body: "阴", lower: true }, { body: "阴", upper: true, lower: true },
    { body: "阳", doji: true }, { body: "X" }, {},
  ].map((input) => ({ input, expected: roundTrip(PAN.klineYongGong(input)) }));

  const suggestGongCases = [
    "问出行", "问来人何时到", "求财", "考学能否中", "失物可寻否", "功名", "文书何时到", "口舌之争",
    "", "天气如何", "问出行以求财", "考学与口舌",
  ].map((input) => ({ input, expected: roundTrip(PAN.suggestGong(input)) }));
  suggestGongCases.push({ input: null, expected: roundTrip(PAN.suggestGong(null)) });

  const splitPriceCases = ["1563.62", "1571.60", "11370.400", "10", "0.0", "abc", "", 1563.62, 8, "007.010"]
    .map((input) => ({ input, expected: roundTrip(QG.splitPrice(input)) }));

  const hexTools = [];
  const pushTool = (op, input, expected) => hexTools.push({ op, input, expected: roundTrip(expected) });
  [...GUA8, "X"].forEach((name) => pushTool("trigramByName", name, QG.trigramByName(name)));
  [[1, 1, 1], [1, 1, 0], [1, 0, 1], [1, 0, 0], [0, 1, 1], [0, 1, 0], [0, 0, 1], [0, 0, 0], [0, 1]]
    .forEach((lines) => pushTool("trigramFromLines", lines, QG.trigramFromLines(lines)));
  [[GUA8[0], GUA8[1]], ["乾", "乾"], ["坤", "坤"], ["离", "兑"], ["巽", "离"], ["震", "坎"], ["艮", "巽"], ["坎", "艮"], ["X", "兑"]]
    .forEach(([up, lo]) => pushTool("linesOfHex", { up, lo }, QG.linesOfHex(up, lo)));
  const SAMPLE_LINES = [
    [1, 1, 0, 1, 1, 1], [1, 1, 1, 1, 1, 1], [0, 0, 0, 0, 0, 0], [1, 0, 1, 1, 1, 1],
    [0, 1, 1, 0, 1, 1], [1, 1, 1, 0, 0, 0], [0, 0, 1, 0, 0, 1], [1, 0, 1, 0, 1, 0], [1, 1, 1],
  ];
  SAMPLE_LINES.forEach((lines) => pushTool("hexName", lines, QG.hexName(lines)));
  [[1, 1, 0, 1, 1, 1], [1, 1, 1, 1, 1, 1], [0, 0, 0, 1, 0, 1], [1, 0, 1, 0, 1, 0], [1, 1]]
    .forEach((lines) => pushTool("hexInfo", lines, QG.hexInfo(lines)));
  [
    { lines: [1, 1, 0, 1, 1, 1], dongYaos: [1, 2, 5] },
    { lines: [1, 1, 1, 1, 1, 1], dongYaos: [3, 6] },
    { lines: [0, 0, 0, 0, 0, 0], dongYaos: [] },
    { lines: [1, 0, 1, 0, 1, 0], dongYaos: 4 },
    { lines: [1, 1, 0, 1, 1, 1], dongYaos: [0, 9] },
    { lines: [1, 1, 0, 1, 1, 1], dongYaos: [6] },
  ].forEach((input) => pushTool("flipYao", input, QG.flipYao(input.lines, input.dongYaos)));
  [0, 1, 7, 10, 13, 25, -3, "x"].forEach((n) => pushTool("guaByTianDiShu", n, QG.guaByTianDiShu(n)));
  [0, 1, 8, 15, 16, 24, -3, "x"].forEach((n) => pushTool("guaByXianTian", n, QG.guaByXianTian(n)));

  // ── 6. 写夹具 ───────────────────────────────────────────
  const counts = {
    qigua: qigua.length,
    derivation: derivation.reduce((acc, p) => acc + p.gongs.length, 0),
    derivationPans: derivation.length,
    siXiang: siXiangRows.length,
    guFa: Object.values(guFa).reduce((acc, rows) => acc + rows.length, 0),
    riCandidates: riCandidates.length,
    klineYongGong: klineYongGongCases.length,
    suggestGong: suggestGongCases.length,
    splitPrice: splitPriceCases.length,
    hexTools: hexTools.length,
  };
  const perMethod = {};
  qigua.forEach((c) => { perMethod[c.method] = (perMethod[c.method] || 0) + 1; });

  const output = {
    schema: 1,
    meta: {
      basis:
        "Windows astrostudyui/src/components/xiaochengtu/core/*.js 原文件未改动，经 esbuild 打包后本进程执行；" +
        "utils/helper 以原函数体同构垫片接入（GuaConst 仅用 littleEndian/randomNum，与卦象无关）。",
      sourceRoot: "astrostudyui/src/components/xiaochengtu",
      originalDir: path.relative(WEB_DIR, SOURCE_ROOT).split(path.sep).join("/"),
      originalFiles,
      vendoredFiles,
      deps: GUA_DEP,
      counts,
      perMethod,
      gongList: GONGS,
      fullCaseCount: qigua.filter((c) => c.expected).length + derivation.filter((p) => p.gongs.some((g) => g.expected)).length,
      canonicalRule: "recursively sorted object keys, JSON.stringify",
      caseRule: "qigua:六起卦法逐输入;derivation:每盘八用宫(zhengTui/pangTui/tuiDao/shuZhan/yingQiTui);四象 64×2 口径",
    },
    qigua,
    derivation,
    siXiang: siXiangRows,
    guFa,
    riCandidates,
    klineYongGong: klineYongGongCases,
    suggestGong: suggestGongCases,
    splitPrice: splitPriceCases,
    hexTools,
  };

  const outPath = path.join(WEB_DIR, "tests", "fixtures", "xiaochengtu-original-source-oracle.json");
  fs.writeFileSync(outPath, `${JSON.stringify(output)}\n`, "utf8");
  const total = Object.values(counts).reduce((a, b) => a + b, 0);
  console.log(
    `xiaochengtu oracle: ${total} cases (qigua ${counts.qigua} / derivation ${counts.derivationPans}×8 / siXiang ${counts.siXiang}) -> ${outPath} (${fs.statSync(outPath).size} bytes)`,
  );
  console.log(`vendored -> ${MOBILE_DIR} (${VENDORED.map((f) => f.name).join(", ")})`);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
