// 巴比伦占星（babylon）与择日盘（election）整技法移植：vendored 文件生成 + 原版金标冻结。
//
// 原版链路（星阙 Windows astrostudyui）：
//   巴比伦：divination/babylon/{units,calendar,microzodiac,mathAstro,horoscope,babylonSchools}.js
//           + divination/data/babylonianData.{js,json} + utils/babylonAiSnapshot.js + utils/julianDayIndex.js
//   择日盘：divination/election/*.js + divination/engine/{chartFacts,utils,aspectsEngine,conditions,moon,
//           radicality,reception,resultShapes,timeLords,almuten}.js + divination/data/*（signs/planets/
//           dignities/hellenisticData/houseMeanings 等已由 astroClassical 批次逐字随包，本批次复用其路径）
//
// 本脚本：
//   ① 把依赖闭包按「正文逐字 + 仅声明变更（import 路径 / require→import）」复制到
//      web/src/platform/babylon/ 与 web/src/platform/election/；
//   ② 用 esbuild 直接执行**未改动的原版模块**冻结金标
//      （babylon ≥200 例：单位/算术历/Uruk 图式/微黄道/System A·B/月亮列/Mul.Apin 表；
//        election ≥200 例：候选日评分/红线与用事条件/尊贵矩阵/阿拉伯点/参考表查表，跨年月与边界）；
//   ③ 落盘两份 fixture：web/tests/fixtures/{babylon,election}-original-source-oracle.json。
//
// 网络/后端链路（returnCharts 的 fetchReturnSet/fetchPdHits、babylonAiSnapshot 的
// fetchBabylonEphemeris）在原版依赖 /chart 后端与 moment；移动端未接线 → 归一化为 fail-closed shim
// （调用即抛「需后端」，绝不返回估算值）。
//
// 运行：node scripts/generate-babylon-election-oracle.cjs
const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");
const Module = require("node:module");
const esbuild = require("../web/node_modules/esbuild");

const repoRoot = path.join(__dirname, "..");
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
const BABYLON_OUT = path.join(repoRoot, "web", "src", "platform", "babylon");
const ELECTION_OUT = path.join(repoRoot, "web", "src", "platform", "election");
const BABYLON_FIXTURE = path.join(repoRoot, "web", "tests", "fixtures", "babylon-original-source-oracle.json");
const ELECTION_FIXTURE = path.join(repoRoot, "web", "tests", "fixtures", "election-original-source-oracle.json");

const sha256 = (buf) => crypto.createHash("sha256").update(buf).digest("hex");
const eol = (s) => String(s).replace(/\r?\n/g, "\r\n");
const BODY_MARK = "// ── vendored-body-begin ──\r\n";
const readOriginal = (rel) => fs.readFileSync(path.join(SRC, rel.split("/").join(path.sep)));
const occurrences = (text, needle) => {
  if (!needle) return 0;
  let n = 0;
  let at = text.indexOf(needle);
  while (at >= 0) { n += 1; at = text.indexOf(needle, at + needle.length); }
  return n;
};
function applyOps(text, ops, label) {
  let out = text;
  ops.forEach((op, i) => {
    const from = eol(op.from);
    const to = eol(op.to);
    const n = occurrences(out, from);
    if (n !== op.count) {
      throw new Error(`${label} op#${i} 期望 ${op.count} 处 ${JSON.stringify(from)}，实得 ${n}`);
    }
    out = out.split(from).join(to);
  });
  return out;
}

// ─────────────────────── ① vendored：仅改写 import 说明符（+ 声明式 require→import） ───────────────────────
const SPEC_RE = /(from\s+|import\s+|require\()'([^']+)'/g;

/** 逐条计算 import 说明符改写 op（按 basename 归置到扁平目录；targets 显式覆盖复用路径）。
 *  相对说明符一律归置;裸说明符（如 'moment'）仅在 targets 显式登记时才改写。 */
function specOps(text, targets) {
  const ops = [];
  const seen = new Map();
  let m = SPEC_RE.exec(text);
  while (m) {
    const spec = m[2];
    const base = spec.slice(spec.lastIndexOf("/") + 1);
    const registered = Object.prototype.hasOwnProperty.call(targets, base);
    if (!spec.startsWith(".") && !registered) { m = SPEC_RE.exec(text); continue; }
    const fallback = base.endsWith(".json") ? "./" + base : "./" + base + ".js";
    const target = registered ? targets[base] : fallback;
    const from = "'" + spec + "'";
    if (from !== "'" + target + "'") {
      if (seen.has(from)) { seen.get(from).count += 1; } else {
        const op = { op: "sub", from, to: "'" + target + "'", count: 1 };
        seen.set(from, op);
        ops.push(op);
      }
    }
    m = SPEC_RE.exec(text);
  }
  return ops;
}

/**
 * require→import 归一化（`require('./x')` 位于函数体内，不能就地替换成 import 声明）：
 *   ① 顶部插入 `import * as __req_x from './x';`；
 *   ② 体内 `require('./x')` 就地替换为标识符 `__req_x`（`const { a } = __req_x;` 语义等价）。
 * 两侧皆非空串，保证「逆向回放」可逐条精确撤销。
 */
function requireImportOps(text) {
  const re = /require\('(\.[^']+)'\)/g;
  const specs = [];
  let m = re.exec(text);
  while (m) { if (specs.indexOf(m[1]) < 0) specs.push(m[1]); m = re.exec(text); }
  if (!specs.length) return [];
  const aliasOf = (spec) => "__req_" + spec.slice(spec.lastIndexOf("/") + 1).replace(/[^A-Za-z0-9_]/g, "_");
  const importLines = [];
  const lineRe = /^import [^\n]*$/gm;
  let im = lineRe.exec(text);
  while (im) { importLines.push(im[0]); im = lineRe.exec(text); }
  if (!importLines.length) throw new Error("requireImportOps: 文件无顶层 import，无法锚定插入点");
  const anchor = importLines[importLines.length - 1];
  const inserted = specs.map((spec) => `import * as ${aliasOf(spec)} from '${spec}';`).join("\n");
  const ops = [];
  specs.forEach((spec) => {
    ops.push({ op: "sub", from: `require('${spec}')`, to: aliasOf(spec), count: occurrences(text, `require('${spec}')`) });
  });
  // 插入 op 置于体内替换之后（逆向回放时先撤插入、再撤体内替换，锚点文本才与之匹配）。
  ops.push({ op: "sub", from: anchor, to: anchor + "\n" + inserted, count: 1 });
  return ops;
}

function headerFor(tag, entry, originalSha, testFile, fixtureName) {
  return eol([
    `/* [vendored-${tag}] 星阙原版逐字移植（Windows Horosa-Web）`,
    ` * 原版路径: ${entry.source}`,
    ` * 原版 sha256: ${originalSha}`,
    ` * 归一化 ${entry.ops.length} 处声明变更（import 路径 / require→import / JSX 扩展名），逐条见`,
    ` *   web/tests/fixtures/${fixtureName}（meta.files["${entry.name}"].normalizations）`,
    ` * 正文与原版逐字一致；还原校验: ${testFile}`,
    ` */`,
  ].join("\n"));
}

/** 生成一个技法的 vendored 文件集：返回 meta.files。 */
function vendorFiles({ tag, outDir, layout, testFile, fixtureName }) {
  fs.mkdirSync(outDir, { recursive: true });
  const filesMeta = {};
  layout.forEach((entry) => {
    const bytes = readOriginal(entry.source);
    const originalSha = sha256(bytes);
    const raw = bytes.toString("utf8");
    let body;
    let ops;
    if (entry.kind === "json") {
      // JSON 数据件：整文件逐字节复制（不加头，保持可 import 的合法 JSON）。
      fs.writeFileSync(path.join(outDir, entry.name), bytes);
      filesMeta[entry.name] = { source: entry.source, kind: "json", originalSha256: originalSha, vendoredSha256: originalSha, normalizations: [] };
      return;
    }
    if (entry.raw) {
      body = raw;
      ops = [];
    } else {
      ops = entry.requireImport ? requireImportOps(raw) : [];
      body = applyOps(raw, ops, entry.name);
      const more = specOps(body, entry.targets || {});
      body = applyOps(body, more, entry.name);
      ops = ops.concat(more);
    }
    const header = headerFor(tag, { ...entry, ops }, originalSha, testFile, fixtureName);
    const text = header + BODY_MARK + body;
    fs.writeFileSync(path.join(outDir, entry.name), Buffer.from(text, "utf8"));
    // 落盘正文为 CRLF（原版即 CRLF）：登记的归一化 op 亦按 CRLF 存，测试端可逐字 split/join 逆向回放。
    const storedOps = ops.map((op) => ({ op: op.op, from: eol(op.from), to: eol(op.to), count: op.count }));
    filesMeta[entry.name] = {
      source: entry.source, kind: entry.kind || "js", originalSha256: originalSha,
      vendoredSha256: sha256(Buffer.from(text, "utf8")), normalizations: storedOps,
    };
    // 自检：逆向回放后必须与原版逐字节一致。
    const undone = (() => {
      let t = text.slice(text.indexOf(BODY_MARK) + BODY_MARK.length);
      for (let i = ops.length - 1; i >= 0; i -= 1) t = t.split(eol(ops[i].to)).join(eol(ops[i].from));
      return t;
    })();
    if (sha256(Buffer.from(undone, "utf8")) !== originalSha) {
      let di = 0;
      while (di < Math.min(undone.length, raw.length) && undone[di] === raw[di]) di += 1;
      throw new Error(`${entry.name} 逆向回放 sha256 与原版不一致（归一化声明不完整）；首个差异 @${di}: ${JSON.stringify(undone.slice(Math.max(0, di - 60), di + 60))} ≠ ${JSON.stringify(raw.slice(Math.max(0, di - 60), di + 60))}`);
    }
    // 自检：不得残留未声明处理的相对 require。
    const leftover = [...body.matchAll(/require\('(\.[^']+)'\)/g)];
    if (leftover.length) {
      throw new Error(`${entry.name} 残留相对 require: ${leftover.map((x) => x[1]).join(", ")}`);
    }
  });
  return filesMeta;
}

// ─────────────────────── ② esbuild 执行未改动的原版模块 ───────────────────────
const NET_STUB = `export default function unavailable(){ throw new Error('oracle stub: backend/unavailable module'); }\nexport const ServerRoot = '';\nexport const ResultKey = 'Result';\nexport function classicalBackendOverridesFromFields(){ return {}; }\nexport function classicalGlobalValue(){ return null; }\nexport function chartAtMoment(){ throw new Error('oracle stub: momentPipe'); }\nexport async function fetchChart(){ throw new Error('oracle stub: services/astro'); }\n`;
function netStubPlugin(filter) {
  return {
    name: "net-stub",
    setup(build) {
      build.onResolve({ filter }, (args) => ({ path: args.path, namespace: "netstub" }));
      build.onLoad({ filter: /.*/, namespace: "netstub" }, () => ({ contents: NET_STUB, loader: "js" }));
    },
  };
}
async function loadOriginal({ entry, outFile, plugins }) {
  const bundle = await esbuild.build({
    stdin: { contents: entry, resolveDir: SRC, sourcefile: "original-oracle-entry.js", loader: "js" },
    bundle: true, write: false, platform: "node", format: "cjs", target: "node20",
    nodePaths: [path.resolve(repoRoot, "web", "node_modules")],
    plugins: plugins || [],
    logLevel: "silent",
  });
  const outPath = path.join(SRC, outFile);
  const mod = new Module(outPath);
  mod.filename = outPath;
  mod.paths = module.paths;
  mod._compile(bundle.outputFiles[0].text, outPath);
  return mod.exports;
}

// ─────────────────────── ③ 通用 case 工具 ───────────────────────
const jsonify = (v) => (v === undefined ? null : JSON.parse(JSON.stringify(v)));
function collector() {
  const cases = [];
  const add = (mod, fn, args, invoke) => {
    let expected;
    try { expected = jsonify(invoke()); } catch (error) {
      expected = { __error: String((error && error.message) || error) };
    }
    cases.push({ module: mod, fn, args: jsonify(args), expected });
  };
  return { cases, add };
}

async function main() {
  const summary = { babylon: 0, election: 0 };

  // ═══════════════════════ 巴比伦占星 ═══════════════════════
  const BABYLON_TARGETS = {
    babylonianData: "./babylonianData.js",
    units: "./units.js",
    calendar: "./calendar.js",
    microzodiac: "./microzodiac.js",
    mathAstro: "./mathAstro.js",
    horoscope: "./horoscope.js",
    julianDayIndex: "./julianDayIndex.js",
    AstroConst: "../../renderers/astroClassical/astroConst.js",
    classicalChartGlobals: "../../renderers/astroClassical/classicalChartGlobals.js",
    request: "./shims/requestUnavailable.js",
    constants: "./shims/constants.js",
  };
  const babylonLayout = [
    "divination/data/babylonianData.js",
    "divination/babylon/units.js",
    "divination/babylon/calendar.js",
    "divination/babylon/microzodiac.js",
    "divination/babylon/mathAstro.js",
    "divination/babylon/horoscope.js",
    "divination/babylon/babylonSchools.js",
    "utils/julianDayIndex.js",
    "utils/babylonAiSnapshot.js",
  ].map((source) => ({
    source,
    name: ({ "divination/data/babylonianData.js": "babylonianData.js", "utils/babylonAiSnapshot.js": "babylonSnapshot.js" })[source]
      || path.basename(source),
    targets: BABYLON_TARGETS,
  }));
  babylonLayout.push({ source: "divination/data/babylonianData.json", name: "babylonianData.json", kind: "json" });
  const babylonFiles = vendorFiles({
    tag: "babylon", outDir: BABYLON_OUT, layout: babylonLayout,
    testFile: "web/tests/babylon-original-source-parity.test.ts",
    fixtureName: "babylon-original-source-oracle.json",
  });

  // fail-closed shim（原版该链路依赖 /chart 与后端历象服务）
  const babylonShims = {
    "shims/requestUnavailable.js": eol(`// 移动端 shim：原版 utils/request 走后端 /chart 与 /astroextra/ephemeris。
// 移动端该链路未接线 → 一切取用即显式失败（fail-closed），绝不返回估算/示例历象。
export default function requestUnavailable(/* url, opts */){
	throw new Error('需后端：巴比伦历象（朔望/邻近食/NA·KUR）与原版 /chart 请求未在移动端接线');
}
`),
    "shims/constants.js": eol(`// 移动端 shim：原版 utils/constants 的 ServerRoot/ResultKey 仅为后端请求服务；
// 移动端所有请求经 shims/requestUnavailable.js 直接抛出「需后端」，此二值无实义。
export const ServerRoot = '';
export const ResultKey = 'Result';
`),
  };
  fs.mkdirSync(path.join(BABYLON_OUT, "shims"), { recursive: true });
  Object.entries(babylonShims).forEach(([rel, text]) => fs.writeFileSync(path.join(BABYLON_OUT, rel), Buffer.from(text, "utf8")));

  // 原版执行（未改动模块）
  const B = await loadOriginal({
    entry: `
import * as Units from "./divination/babylon/units.js";
import * as Calendar from "./divination/babylon/calendar.js";
import * as Micro from "./divination/babylon/microzodiac.js";
import * as MathAstro from "./divination/babylon/mathAstro.js";
import * as Horoscope from "./divination/babylon/horoscope.js";
import * as Data from "./divination/data/babylonianData.js";
import * as Schools from "./divination/babylon/babylonSchools.js";
import * as Snapshot from "./utils/babylonAiSnapshot.js";
module.exports = { Units, Calendar, Micro, MathAstro, Horoscope, Data, Schools, Snapshot };
`,
    outFile: "__babylon_oracle.cjs",
    plugins: [netStubPlugin(/^\.\/request$|^\.\/constants$|utils\/classicalChartGlobals$/)],
  });

  {
    const { cases, add } = collector();
    const U = B.Units, C = B.Calendar, MZ = B.Micro, MA = B.MathAstro, H = B.Horoscope, D = B.Data, S = B.Schools, SN = B.Snapshot;

    // ── 六十进制与单位 ──
    ["33;8,45", "2,17;4,48,53,20", "277", "4,37", "-4;25", "0;0,50", "29;31,50,8,20", "12;22,8", "12;22,8,53,20",
      "11;4", "1;1,50,40", "6,11;4", "1,57;47,57,46,40", "2,17;4,48,53,20", "2;45,55,33,20", "2,7;26,26,40",
      "", "0", "0;0", "59;59", "1;0,0,0", "1,0;0,1", " 33;8,45 ", "−11;3,10", "11;3,10", "48;43,18",
      "2;30", "10;45", "5;30", "28;7,30"].forEach((s, i) => add("units", "sexParse", [s], () => U.sexParse(s)));
    add("units", "sexParse", [137.0802], () => U.sexParse(137.0802));
    [[33.145833, {}], [137.0802, { intGroups: true }], [0.5, { frac: 3 }], [-4.4167, { frac: 2 }],
      [360, { frac: 0 }], [0.9999, { frac: 2 }], [59.9999, { frac: 2 }], [1 / 3, { frac: 4 }],
      [2.5, { intGroups: true, frac: 1 }], [371.0667, { frac: 2 }]].forEach(([v, o]) => add("units", "sexFormat", [v, o], () => U.sexFormat(v, o)));
    [[2.5], [-2.5], [360], [1e-6], [1e6]].forEach(([v]) => add("units", "sexFormat", [v], () => U.sexFormat(v)));
    [0, 1, 6, 12, 30, 180, 359.5, -1, -370, 720].forEach((us) => {
      add("units", "usToHours", [us], () => U.usToHours(us));
      add("units", "usToBeru", [us], () => U.usToBeru(us));
      add("units", "beruToUs", [us], () => U.beruToUs(us));
      add("units", "largeHoursToUs", [us], () => U.largeHoursToUs(us));
      add("units", "usToLargeHours", [us], () => U.usToLargeHours(us));
    });
    [[2.2], [2], [2.5], [1]].forEach(([cd]) => {
      add("units", "cubitToDeg", [3, cd], () => U.cubitToDeg(3, cd));
      add("units", "degToCubit", [7.5, cd], () => U.degToCubit(7.5, cd));
      add("units", "fingerToDeg", [24, cd], () => U.fingerToDeg(24, cd));
    });
    add("units", "cubitToDeg", [2], () => U.cubitToDeg(2));
    [0, 1, 50, 180].forEach((se) => { add("units", "seToDeg", [se], () => U.seToDeg(se)); add("units", "eclipseFingerToSe", [se], () => U.eclipseFingerToSe(se)); });
    [0, 11.067, 371.0667, 29.5306].forEach((t) => {
      add("units", "tithiToDays", [t], () => U.tithiToDays(t));
      add("units", "daysToTithi", [t], () => U.daysToTithi(t));
      add("units", "tithiToMonthsDays", [t], () => U.tithiToMonthsDays(t));
    });
    [[1, 0], [1, 19.5], [12, 30], [6.5, 15], [10, 17], [-1, 0], [13, 359.9]].forEach(([sg, dg]) => {
      add("units", "signDegToLon", [sg, dg], () => U.signDegToLon(sg, dg));
    });
    [0, 15, 29.999, 30, 179.5, 359.9, 360, -15, 720.5].forEach((lon) => {
      add("units", "lonToSignDeg", [lon], () => U.lonToSignDeg(lon));
      add("units", "norm360", [lon], () => U.norm360(lon));
    });

    // ── 算术历（塞琉古纪元 + 19 年 7 闰）──
    [[-310, 4, 3], [-311, 4, 2], [1, 1, 1], [2026, 10, 17], [1582, 10, 15], [1582, 10, 4], [0, 1, 1], [-1000, 6, 30]]
      .forEach(([y, m, d]) => add("calendar", "julianToJdn", [y, m, d], () => C.julianToJdn(y, m, d)));
    [1600000, 1721426, 2460000, 2299160, 2299161, 1000000, 3000000].forEach((jdn) => {
      add("calendar", "jdnToJulian", [jdn], () => C.jdnToJulian(jdn));
      add("calendar", "jdnToGregorian", [jdn], () => C.jdnToGregorian(jdn));
      add("calendar", "jdnToDateStr", [jdn], () => C.jdnToDateStr(jdn));
    });
    [0, 1, 12, 13, 100, 235, 2350, -12].forEach((k) => add("calendar", "monthStartJdn", [k], () => C.monthStartJdn(k)));
    [1, 2, 3, 6, 8, 11, 14, 17, 18, 19, 20, 40, -1, 0].forEach((y) => {
      add("calendar", "monthsBeforeSeYear", [y], () => C.monthsBeforeSeYear(y));
      add("calendar", "cycleYearOf", [y], () => C.cycleYearOf(y));
      add("calendar", "isLeapSeYear", [y], () => C.isLeapSeYear(y));
      add("calendar", "leapMonthType", [y], () => C.leapMonthType(y));
      add("calendar", "monthsOfSeYear", [y], () => C.monthsOfSeYear(y));
      add("calendar", "urukSchemeOf", [y], () => C.urukSchemeOf(y));
    });
    [[1, 0, 1], [1, 5, 30], [17, 6, 1], [17, 6, 40, true], [100, 11, 30], [90, 5, 15], [40, 12, 20]]
      .forEach(([y, idx, day]) => add("calendar", "babylonianToJdn", [y, idx, day], () => C.babylonianToJdn(y, idx, day)));
    [1600000, 1721426, 1800000, 2000000, 2460000, 2470000, 1900000].forEach((jdn) => {
      add("calendar", "jdnToBabylonian", [jdn], () => C.jdnToBabylonian(jdn));
      add("calendar", "jdnToBabylonianText", [jdn], () => C.formatBabylonianDate(C.jdnToBabylonian(jdn)));
    });
    add("calendar", "const", ["SE1_NISANNU1_JDN"], () => C.SE1_NISANNU1_JDN);
    add("calendar", "const", ["MONTHS"], () => C.MONTHS);
    add("calendar", "const", ["LEAP_YEARS_IN_CYCLE"], () => C.LEAP_YEARS_IN_CYCLE);
    [[{ m: 1, t: 1 }], [{ m: 12, t: 30 }], [{ m: 6, t: 20 }], [{ m: 8, t: 5 }]].forEach(([md]) => add("calendar", "formatSchematic", [md], () => C.formatSchematic(md)));
    add("calendar", "arsacidOf", [90], () => C.arsacidOf(90));
    [1600000, 1721426, 2460000, 2451545].forEach((jd) => add("calendar", "solarLongitudeApprox", [jd], () => C.solarLongitudeApprox(jd)));
    [[-310, 90], [-310, 0], [-310, 270], [1, 90], [1900, 180], [2000, 90]].forEach(([y, t]) => add("calendar", "solsticeEquinoxJd", [y, t], () => C.solsticeEquinoxJd(y, t)));

    // ── 微黄道（×12 / ×13 / ×277）──
    [["B"], ["A"]].forEach(([variant]) => {
      [0, 5, 14.99, 15, 17, 29.99, 45, 105, 179.5, 270, 359.9, -15].forEach((lon) => {
        add("micro", "dodeca12", [lon, variant], () => MZ.dodeca12(lon, variant));
      });
    });
    [1, 6, 12].forEach((sg) => [1, 6, 12].forEach((k) => {
      add("micro", "microSegment", [sg, k], () => MZ.microSegment(sg, k));
      add("micro", "microSegmentRange", [sg, k], () => MZ.microSegmentRange(sg, k));
    }));
    [0, 17, 105, 200, 359.5].forEach((lon) => {
      add("micro", "kalendertextD", [lon], () => MZ.kalendertextD(lon));
      add("micro", "kalendertextK", [lon], () => MZ.kalendertextK(lon));
      add("micro", "lonToSchematicDate", [lon], () => MZ.lonToSchematicDate(lon));
    });
    [[10, 17], [1, 0], [12, 29.5]].forEach(([mn, d]) => add("micro", "schematicDateToLon", [mn, d], () => MZ.schematicDateToLon(mn, d)));
    add("micro", "buildMicroGrid", [], () => MZ.buildMicroGrid());

    // ── System A / System B 数理引擎 ──
    [[10, 1, 28, 38, 3], [35, 1, 28, 38, 3], [36, -1, 28, 38, 3], [27, 1, 28, 38, 3], [10, 1, 28, 38, 30]].forEach(([v, dir, m, M, d]) => {
      add("math", "zigzagNext", [v, dir, m, M, d], () => MA.zigzagNext(v, dir, m, M, d));
    });
    [[{ m: "1,57;47,57,46,40", M: "2,17;4,48,53,20", d: "2;45,55,33,20", mu: "2,7;26,26,40" }, 6, 100, 1]]
      .forEach(([p, n, v0, dir0]) => add("math", "zigzagSeq", [v0, dir0, n, p], () => MA.zigzagSeq(v0, dir0, n, p)));
    [0, 90, 163, 180, 356, 357, 358].forEach((lam) => {
      add("math", "zoneOf", [lam, B.Data.SYSTEM_A.jupiter.zones], () => MA.zoneOf(lam, B.Data.SYSTEM_A.jupiter.zones));
      add("math", "zoneOf", [lam, B.Data.SYSTEM_A.mars.zones], () => MA.zoneOf(lam, B.Data.SYSTEM_A.mars.zones));
    });
    B.Data.SYSTEM_A.jupiter.zones.forEach((z, i) => {
      add("math", "stepAdvance", [z.from ?? 0, B.Data.SYSTEM_A.jupiter.zones], () => MA.stepAdvance(z.from ?? 0, B.Data.SYSTEM_A.jupiter.zones));
    });
    [0, 100, 300].forEach((lam) => add("math", "synodicSeriesA", [lam, B.Data.SYSTEM_A.jupiter.zones, 6], () => MA.synodicSeriesA(lam, B.Data.SYSTEM_A.jupiter.zones, 6)));
    [0, 200].forEach((lam) => add("math", "synodicSeriesB", [lam, U.sexParse(B.Data.SYSTEM_B.jupiter.mu), 1, 6, B.Data.SYSTEM_B.jupiter], () => MA.synodicSeriesB(lam, U.sexParse(B.Data.SYSTEM_B.jupiter.mu), 1, 6, B.Data.SYSTEM_B.jupiter)));
    [[0, 5], [100, 8]].forEach(([lam, n]) => add("math", "jupiterSeriesA", [lam, n], () => MA.jupiterSeriesA(lam, n)));
    add("math", "jupiterSeriesA", [0, 4, "A1"], () => MA.jupiterSeriesA(0, 4, "A1"));
    add("math", "saturnSeriesA", [0, 8], () => MA.saturnSeriesA(0, 8));
    add("math", "marsSeriesA", [0, 8], () => MA.marsSeriesA(0, 8));
    ["el", "mf", "ml", "ef"].forEach((ph) => add("math", "venusSeriesA", [0, ph, 6], () => MA.venusSeriesA(0, ph, 6)));
    ["mf", "ef", "ml", "el"].forEach((ph) => add("math", "mercurySeriesA", [0, ph, 6], () => MA.mercurySeriesA(0, ph, 6)));
    add("math", "mercuryA3Series", [0, 4], () => MA.mercuryA3Series(0, 4));
    add("math", "jupiterSeriesB", [0, 8], () => MA.jupiterSeriesB(0, 8));
    [[0], [90], [180], [270], [4498], [100]].forEach(([t]) => add("math", "trapezoid", [t], () => ({
      v0: MA.TRAPEZOID.v0, k: MA.TRAPEZOID.k, tau: MA.TRAPEZOID.tau,
      posAt: MA.TRAPEZOID.posAt(t), veloAt: MA.TRAPEZOID.veloAt(t),
    })));
    [0, 10, 90, 100, 180, 270, 350, 359.99].forEach((lon) => {
      add("math", "dayLengthC", [lon, 10], () => MA.dayLengthC(lon, 10));
      add("math", "dayLengthC", [lon, 8], () => MA.dayLengthC(lon, 8));
      add("math", "dayLengthC", [lon], () => MA.dayLengthC(lon));
    });
    [[180, 216], [216, 144], [180, 180]].forEach(([a, b]) => add("math", "cPrime", [a, b], () => MA.cPrime(a, b)));
    [[6, undefined, undefined], [40, undefined, undefined]].forEach(([n]) => add("math", "lunarPhiSeq", [n], () => MA.lunarPhiSeq(n)));
    [0, 100, 163, 357].forEach((lon) => add("math", "lunarBSeq", [lon, 6], () => MA.lunarBSeq(lon, 6)));
    add("math", "lunarFSeqA", [6], () => MA.lunarFSeqA(6));
    add("math", "const", ["LUNAR_PHI"], () => MA.LUNAR_PHI);
    add("math", "const", ["LUNAR_F_A"], () => MA.LUNAR_F_A);
    add("math", "const", ["TRAPEZOID"], () => ({ v0: MA.TRAPEZOID.v0, k: MA.TRAPEZOID.k, tau: MA.TRAPEZOID.tau }));
    add("math", "const", ["JUPITER_PUSHES"], () => MA.JUPITER_PUSHES);
    add("math", "const", ["ACT817_RULE"], () => MA.ACT817_RULE);
    add("math", "sarosPattern", [], () => MA.sarosPattern());
    [[0, 400], [100, 250], [50, 60]].forEach(([anchor, span]) => add("math", "eclipsePossibilities", [anchor, span], () => MA.eclipsePossibilities(anchor, span)));
    add("math", "sarosInfo", [], () => MA.sarosInfo());
    add("math", "verifyPeriods", [], () => MA.verifyPeriods());
    add("math", "const", ["LUNAR_SOLAR_ZONES"], () => MA.LUNAR_SOLAR_ZONES);
    add("math", "const", ["LUNAR_SOLAR_B"], () => MA.LUNAR_SOLAR_B);

    // ── 个人星盘装配（buildHoroscope）──
    const lonsSets = [
      { sun: 15, moon: 100, jupiter: 200, venus: 50, mercury: 20, saturn: 300, mars: 195 },
      { sun: 0, moon: 0, jupiter: 0, venus: 0, mercury: 0, saturn: 0, mars: 0 },
      { sun: 359.9, moon: 12.5, jupiter: 180.4, venus: 95.1, mercury: 205, saturn: 17.3, mars: 88 },
      { sun: 15 },
      {},
    ];
    lonsSets.forEach((lons) => {
      [1600000, 1721426, 2460000].forEach((jdn) => {
        ["B", "A"].forEach((variant) => {
          add("horoscope", "buildHoroscope", [lons, jdn, { dodecaVariant: variant }], () => {
            const bab = H.buildHoroscope(lons, jdn, { dodecaVariant: variant });
            return { ...bab, kiVerdict: bab.rows.map((r) => H.kiVerdict(r)) };
          });
        });
      });
    });

    // ── 数据表 helper（Mul.Apin / 旺位 / 三分 / 界 / 四国 / 升时）──
    [0, 1, 6, 7, 12, 13].forEach((n) => add("data", "babylonSign", [n], () => D.babylonSign(n)));
    ["moon", "sun", "jupiter", "venus", "mercury", "saturn", "mars", "nibiru"].forEach((k) => add("data", "babylonPlanet", [k], () => D.babylonPlanet(k)));
    ["sun", "moon", "jupiter", "mercury", "saturn", "mars", "venus"].forEach((k) => add("data", "exaltationOf", [k], () => D.exaltationOf(k)));
    [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].forEach((sg) => {
      add("data", "triplicityOfSign", [sg], () => D.triplicityOfSign(sg));
      add("data", "triplicityOfMonth", [sg], () => D.triplicityOfMonth(sg));
      add("data", "landOfMonth", [sg], () => D.landOfMonth(sg));
      add("data", "risingTimeOfSign", [sg], () => D.risingTimeOfSign(sg));
    });
    [0, 0.9, 1, 5, 5.99, 6, 12.5, 20, 25, 25.5, 29.9, 30, 45, -1].forEach((deg) => add("data", "termLordOfDeg", [deg], () => D.termLordOfDeg(deg)));
    [1, 3, 5, 6, 12, 13, 20, 21, 25, 26, 30, 31, 0].forEach((day) => add("data", "daySegmentLord", [day], () => D.daySegmentLord(day)));
    [0, 30, 45, 105, 179.9, 180, 359.9].forEach((lon) => add("data", "cumulativeRisingTime", [lon], () => D.cumulativeRisingTime(lon)));
    add("data", "const", ["MULAPIN"], () => D.MULAPIN);
    add("data", "const", ["BABYLON_ZIQPU"], () => D.BABYLON_ZIQPU);
    add("data", "const", ["BABYLON_ZIQPU_MULAPIN"], () => D.BABYLON_ZIQPU_MULAPIN);
    add("data", "const", ["BABYLON_NORMAL_STARS"], () => D.BABYLON_NORMAL_STARS);
    add("data", "const", ["BABYLON_PLANETS"], () => D.BABYLON_PLANETS);
    add("data", "const", ["BABYLON_SIGNS"], () => D.BABYLON_SIGNS);
    add("data", "const", ["NOTES"], () => D.NOTES);
    add("data", "const", ["GOAL_YEAR"], () => D.GOAL_YEAR);
    add("data", "const", ["LUNAR_SIX"], () => D.LUNAR_SIX);
    add("data", "const", ["EAE"], () => D.EAE);
    add("data", "const", ["HEMEROLOGY"], () => D.HEMEROLOGY);
    add("data", "const", ["SAROS"], () => D.SAROS);
    add("data", "const", ["FOUR_LANDS"], () => D.FOUR_LANDS);
    add("data", "const", ["SYSTEM_A"], () => D.SYSTEM_A);
    add("data", "const", ["SYSTEM_B"], () => D.SYSTEM_B);
    add("data", "const", ["DATE_CONSTANTS"], () => D.DATE_CONSTANTS);
    add("data", "const", ["PERIOD_RELATIONS"], () => D.PERIOD_RELATIONS);
    add("data", "const", ["RISING_TIMES"], () => D.RISING_TIMES);
    add("data", "const", ["MICROZODIAC_EXTRA"], () => D.MICROZODIAC_EXTRA);
    add("data", "const", ["KALENDERTEXT_GOLDEN"], () => D.KALENDERTEXT_GOLDEN);
    add("data", "const", ["BABYLON_CONSTANTS"], () => D.BABYLON_CONSTANTS);

    // ── 派系三档 ──
    ["swissA10", "systemA", "systemB", "nope"].forEach((id) => {
      add("schools", "schemeOf", [id], () => S.schemeOf(id));
      add("schools", "presetOf", [{ ephemerisSource: id === "systemA" ? "systemA" : id === "systemB" ? "systemB" : "swiss", solstice: id === "systemB" ? "B8" : "A10" }], () => S.presetOf({ ephemerisSource: id === "systemA" ? "systemA" : id === "systemB" ? "systemB" : "swiss", solstice: id === "systemB" ? "B8" : "A10" }));
    });
    add("schools", "presetOf", [{ solstice: "B8" }], () => S.presetOf({ solstice: "B8" }));
    ["swissA10", "systemA", "systemB"].forEach((id) => {
      add("schools", "judgeOpts", [id, null], () => S.judgeOpts(id, null));
      add("schools", "judgeOpts", [id, { era: "arsacid" }], () => S.judgeOpts(id, { era: "arsacid" }));
      add("schools", "backendFields", [id, null], () => S.backendFields(id, null));
      add("schools", "backendFields", [id, { solstice: "B8" }], () => S.backendFields(id, { solstice: "B8" }));
    });
    S.PRODUCTS.map((p) => p.key).forEach((tab) => {
      add("schools", "schemeAffectsTab", [tab], () => S.schemeAffectsTab(tab));
      add("schools", "schemeVaryingKeysForTab", [tab], () => S.schemeVaryingKeysForTab(tab));
      add("schools", "schemeVaryingKeysElsewhere", [tab], () => S.schemeVaryingKeysElsewhere(tab));
    });
    add("schools", "schemeKeyLabel", ["ephemerisSource"], () => S.schemeKeyLabel("ephemerisSource"));
    add("schools", "selectOptions", [], () => S.selectOptions());
    add("schools", "const", ["PRODUCTS"], () => S.PRODUCTS);
    add("schools", "const", ["SCHEME_ORDER"], () => S.SCHEME_ORDER);
    add("schools", "const", ["SCHEME_VARYING_KEYS"], () => S.SCHEME_VARYING_KEYS);
    add("schools", "const", ["BABYLON_PARAM_SPEC"], () => S.BABYLON_PARAM_SPEC);

    // ── AI 快照文本（纯函数；历象段由 opts.ephemDigest 注入）──
    const snapLons = { sun: 15, moon: 100, jupiter: 200, venus: 50, mercury: 20, saturn: 300, mars: 195 };
    [[2460000, { schemeCn: "现代实位·A 规范", solstice: "A10", era: "seleucid", dodecaVariant: "B" }],
      [2460000, { solstice: "B8", era: "arsacid", dodecaVariant: "A", ephemDigest: { fullBefore: { date: "2026-09-26", sign: "Pisces" }, newNear: { date: "2026-10-10", jd: 2461000 }, eclipses: [{ date: "2026-08-28", kind: "月食", sub: "偏食", digit: 6, before: true }], na: 12.5, kur: 9.9 } }],
      [2000000, { lons: snapLons }]].forEach(([jdn, opts]) => {
      add("snapshot", "buildBabylonSnapshotTextFromLons", [snapLons, jdn, opts], () => SN.buildBabylonSnapshotText(H.buildHoroscope(snapLons, jdn, opts), { ...opts, lons: opts.lons || snapLons }));
    });
    add("snapshot", "buildBabylonEphemerisSectionFromLons", [snapLons, 2460000, { ephemerisSource: "systemB", solstice: "B8" }], () => SN.buildBabylonEphemerisSection(H.buildHoroscope(snapLons, 2460000, {}), snapLons, { ephemerisSource: "systemB", solstice: "B8" }));
    add("snapshot", "buildBabylonHemerologySectionFromLons", [snapLons, 2460000], () => SN.buildBabylonHemerologySection(H.buildHoroscope(snapLons, 2460000, {})));
    add("snapshot", "buildBabylonAlmanacSectionFromLons", [snapLons, 2460000], () => SN.buildBabylonAlmanacSection(H.buildHoroscope(snapLons, 2460000, {})));
    add("snapshot", "digestBabylonEphemeris", [null, 2460000], () => SN.digestBabylonEphemeris(null, 2460000));
    const ephemSample = {
      lunarPhases: [
        { phase: "Full Moon", jd: 2459990, date: "2026-09-26", sign: "Pisces" },
        { phase: "New Moon", jd: 2460005, date: "2026-10-10", sign: "Libra" },
        { phase: "Full Moon", jd: 2460025, date: "2026-10-25", sign: "Aries" },
      ],
      eclipses: [
        { date: "2026-08-28", type: "lunar_eclipse", eclipseType: "partial", digit: 6, sign: "Pisces", jd: 2459960 },
        { date: "2026-09-11", type: "solar_eclipse", eclipseType: "total", sign: "Virgo", jd: 2459980 },
      ],
    };
    add("snapshot", "digestBabylonEphemeris", [ephemSample, 2460000], () => SN.digestBabylonEphemeris(ephemSample, 2460000));
    const lonsChartSample = { chart: { objects: [
      { id: "Moon", lon: 100 }, { id: "Sun", lon: 15 }, { id: "Jupiter", lon: 200 },
      { id: "Venus", lon: 50 }, { id: "Mercury", lon: 20 }, { id: "Saturn", lon: 300 },
      { id: "Mars", lon: 195 }, { id: "Asc", lon: 0 }, { id: "Zzz", lon: 1 },
    ] } };
    add("snapshot", "chartToLons", [lonsChartSample], () => SN.chartToLons(lonsChartSample));

    summary.babylon = cases.length;
    const out = {
      schema: "babylon-original-source-oracle/v1",
      meta: {
        basis: "原版 astrostudyui/src 未改动 JS 经 esbuild 独立执行（import/require 由打包器解析为同一模块）；后端/网络链路（utils/request、utils/constants）仅在执行期被 fail-closed stub 顶替，本批金标不含任何后端链路。",
        originalRoot: "Horosa-Web-App-comprehensively-improved-Windows/local/workspace/Horosa-Web-55c75c5b088252fbd718afeffa6d5bcb59254a0c/astrostudyui/src",
        headerBegin: "/* [vendored-babylon]",
        bodyMark: BODY_MARK,
        testFile: "web/tests/babylon-original-source-parity.test.ts",
        files: babylonFiles,
        shims: Object.keys(babylonShims),
        realOriginalModules: true,
        caseCount: cases.length,
      },
      cases,
    };
    fs.writeFileSync(BABYLON_FIXTURE, JSON.stringify(out));
    console.log("BABYLON", cases.length, "cases;", Object.keys(babylonFiles).length, "vendored files");
  }

  // ═══════════════════════ 择日盘 ═══════════════════════
  // 复用 astroClassical 批次已逐字随包的模块（不重复 vendored，只改写 import 路径）。
  const ELECTION_TARGETS = {
    signs: "../../renderers/astroClassical/signs.js",
    planets: "../../renderers/astroClassical/planets.js",
    dignities: "../../renderers/astroClassical/dignities.js",
    hellenisticData: "../../renderers/astroClassical/hellenisticData.js",
    houseMeanings: "../../renderers/astroClassical/houseMeanings.js",
    utils: "../../renderers/astroClassical/chartUtils.js",
    chartFacts: "../../renderers/astroClassical/chartFacts.js",
    almuten: "../../renderers/astroClassical/almuten.js",
    classicalChartGlobals: "../../renderers/astroClassical/classicalChartGlobals.js",
    moment: "./shims/momentUnavailable.js",
    momentPipeline: "./shims/momentPipelineUnavailable.js",
    astro: "./shims/astroUnavailable.js",
  };
  const ELECTION_SOURCES = [
    "divination/election/considerations.js",
    "divination/election/dignityReport.js",
    "divination/election/electionEngine.js",
    "divination/election/electionParams.js",
    "divination/election/electionSnapshot.js",
    "divination/election/hardFlags.js",
    "divination/election/lotsEngine.js",
    "divination/election/modules.js",
    "divination/election/mundaneIntegration.js",
    "divination/election/natalIntegration.js",
    "divination/election/orbPolicy.js",
    "divination/election/returnCharts.js",
    "divination/election/rulePacks.js",
    "divination/election/scoring.js",
    "divination/election/westernSchools.js",
    "divination/election/workflow.js",
    "divination/engine/aspectsEngine.js",
    "divination/engine/conditions.js",
    "divination/engine/moon.js",
    "divination/engine/paransLocal.js",
    "divination/engine/radicality.js",
    "divination/engine/reception.js",
    "divination/engine/resultShapes.js",
    "divination/engine/timeLords.js",
    "divination/data/accidentalDignity.js",
    "divination/data/aspects.js",
    "divination/data/bodyParts.js",
    "divination/data/castMoments.js",
    "divination/data/decanImages.js",
    "divination/data/egyptianDays.js",
    "divination/data/fixedStars.js",
    "divination/data/lots.js",
    "divination/data/lunarMansions.js",
    "divination/data/planetaryHours.js",
    "divination/data/signFertility.js",
    "divination/data/themaMundi.js",
    "divination/data/topicMaster.js",
  ];
  const electionLayout = ELECTION_SOURCES.map((source) => ({
    source, name: path.basename(source), targets: ELECTION_TARGETS, requireImport: true,
  }));
  const electionFiles = vendorFiles({
    tag: "election", outDir: ELECTION_OUT, layout: electionLayout,
    testFile: "web/tests/election-original-source-parity.test.ts",
    fixtureName: "election-original-source-oracle.json",
  });

  const electionShims = {
    "shims/momentUnavailable.js": eol(`// 移动端 shim：原版 returnCharts 用 moment 求回归精确时刻（依 /chart 后端逐次排盘）。
// 移动端该链路未接线 → 取用即显式失败（fail-closed），绝不返回估算回归时刻。
export default function momentUnavailable(){
	throw new Error('需后端：回归盘求解依赖 moment 时间管线与排盘后端，移动端暂未接线');
}
`),
    "shims/momentPipelineUnavailable.js": eol(`// 移动端 shim：原版 divination/mundane/momentPipeline 的 chartAtMoment/fetchMundaneEvents
// 逐次请求 /chart 后端。移动端未接线 → 取用即显式失败（fail-closed）。
export async function chartAtMoment(){
	throw new Error('需后端：时势盘（chartAtMoment）依赖 /chart 后端，移动端暂未接线');
}
export async function fetchMundaneEvents(){
	throw new Error('需后端：时势事件（fetchMundaneEvents）依赖后端，移动端暂未接线');
}
`),
    "shims/astroUnavailable.js": eol(`// 移动端 shim：原版 services/astro.fetchChart 走后端 /chart。移动端主限命中列表未接线 → fail-closed。
export async function fetchChart(){
	throw new Error('需后端：主限命中（fetchChart）依赖 /chart 后端，移动端暂未接线');
}
export default { fetchChart };
`),
  };
  fs.mkdirSync(path.join(ELECTION_OUT, "shims"), { recursive: true });
  Object.entries(electionShims).forEach(([rel, text]) => fs.writeFileSync(path.join(ELECTION_OUT, rel), Buffer.from(text, "utf8")));

  // 原版执行（未改动模块；仅后端/moment 链路 stub）
  const E = await loadOriginal({
    entry: `
import * as Engine from "./divination/election/electionEngine.js";
import * as Dignity from "./divination/election/dignityReport.js";
import * as Flags from "./divination/election/hardFlags.js";
import * as Packs from "./divination/election/rulePacks.js";
import * as Scoring from "./divination/election/scoring.js";
import * as Lots from "./divination/election/lotsEngine.js";
import * as Cons from "./divination/election/considerations.js";
import * as Params from "./divination/election/electionParams.js";
import * as Schools from "./divination/election/westernSchools.js";
import * as Snap from "./divination/election/electionSnapshot.js";
import * as Workflow from "./divination/election/workflow.js";
import * as Orb from "./divination/election/orbPolicy.js";
import * as Modules from "./divination/election/modules.js";
import * as Natal from "./divination/election/natalIntegration.js";
import * as Mundane from "./divination/election/mundaneIntegration.js";
import * as ReturnCharts from "./divination/election/returnCharts.js";
import * as Facts from "./divination/engine/chartFacts.js";
import * as Aspects from "./divination/engine/aspectsEngine.js";
import * as Moon from "./divination/engine/moon.js";
import * as Radical from "./divination/engine/radicality.js";
import * as Cond from "./divination/engine/conditions.js";
import * as Recep from "./divination/engine/reception.js";
import * as TimeLords from "./divination/engine/timeLords.js";
import * as Parans from "./divination/engine/paransLocal.js";
import * as Topics from "./divination/data/topicMaster.js";
import * as Cast from "./divination/data/castMoments.js";
import * as Stars from "./divination/data/fixedStars.js";
import * as Mansions from "./divination/data/lunarMansions.js";
import * as Egyptian from "./divination/data/egyptianDays.js";
import * as Fertility from "./divination/data/signFertility.js";
import * as AspectData from "./divination/data/aspects.js";
import * as DignityData from "./divination/data/dignities.js";
import * as PlanetaryHours from "./divination/data/planetaryHours.js";
import * as Thema from "./divination/data/themaMundi.js";
import * as Decan from "./divination/data/decanImages.js";
import * as BodyParts from "./divination/data/bodyParts.js";
import * as Signs from "./divination/data/signs.js";
import * as Planets from "./divination/data/planets.js";
import * as Hellenistic from "./divination/data/hellenisticData.js";
module.exports = { Engine, Dignity, Flags, Packs, Scoring, Lots, Cons, Params, Schools, Snap, Workflow, Orb, Modules, Natal, Mundane, ReturnCharts, Facts, Aspects, Moon, Radical, Cond, Recep, TimeLords, Parans, Topics, Cast, Stars, Mansions, Egyptian, Fertility, AspectData, DignityData, PlanetaryHours, Thema, Decan, BodyParts, Signs, Planets, Hellenistic };
`,
    outFile: "__election_oracle.cjs",
    plugins: [netStubPlugin(/^moment$|services\/astro$|mundane\/momentPipeline$/)],
  });

  // 用事总表与分组（原版 ElectionMain.js 组件内嵌;逐字提取为随包数据件,供移动端面板共用单一真值）。
  const mainSrc = readOriginal("components/election/ElectionMain.js").toString("utf8");
  const extractLiteral = (src, name, exported) => {
    const re = new RegExp(`${exported ? "export " : ""}const ${name}\\s*=\\s*`, "m");
    const at = re.exec(src);
    if (!at) throw new Error(`ElectionMain.js 提取 ${name} 失败`);
    const start = at.index;
    let i = src.indexOf("=", start) + 1;
    let depth = 0;
    for (; i < src.length; i += 1) {
      const ch = src[i];
      if (ch === "[" || ch === "{") depth += 1;
      else if (ch === "]" || ch === "}") { depth -= 1; if (depth === 0) { i += 1; break; } }
    }
    const text = src.slice(start, i) + ";";
    return { text: exported ? text : text.replace(/^const /, "export const "), raw: text };
  };
  const topicsLit = extractLiteral(mainSrc, "ELECTION_TOPICS", true);
  const groupsLit = extractLiteral(mainSrc, "ELECTION_TOPIC_GROUPS", true);
  const gradeLit = extractLiteral(mainSrc, "GRADE_DOT", false);
  const extractedTopics = {
    ELECTION_TOPICS: { text: topicsLit.raw, value: new Function(`return ${topicsLit.raw.replace(/^export const ELECTION_TOPICS = /, "").replace(/;$/, "")}`)() },
    ELECTION_TOPIC_GROUPS: { text: groupsLit.raw, value: new Function(`return ${groupsLit.raw.replace(/^export const ELECTION_TOPIC_GROUPS = /, "").replace(/;$/, "")}`)() },
    GRADE_DOT: { text: gradeLit.raw, value: new Function(`return ${gradeLit.raw.replace(/^const GRADE_DOT = /, "").replace(/;$/, "")}`)() },
  };
  const topicsFile = eol([
    "/* [extracted-election] 星阙原版逐字提取（Windows Horosa-Web）",
    " * 原版路径: components/election/ElectionMain.js",
    " * 提取块: ELECTION_TOPICS（26 用事总表）/ ELECTION_TOPIC_GROUPS（分组）/ GRADE_DOT（分级色点）",
    " *   三处均为纯字面量 const,正文逐字;逐块 sha256 与提取值见",
    " *   web/tests/fixtures/election-original-source-oracle.json（meta.extracted.electionMain）",
    " * 提取校验: web/tests/election-original-source-parity.test.ts",
    " */",
  ].join("\n")) + "\n" + topicsLit.text + "\n" + eol(groupsLit.text) + "\n" + eol(gradeLit.text) + "\n";
  fs.writeFileSync(path.join(ELECTION_OUT, "electionTopics.js"), Buffer.from(topicsFile, "utf8"));
  const electionTopicsMeta = {
    source: "components/election/ElectionMain.js",
    ELECTION_TOPICS: { text: topicsLit.raw, sha256: sha256(Buffer.from(topicsLit.raw, "utf8")), value: extractedTopics.ELECTION_TOPICS.value },
    ELECTION_TOPIC_GROUPS: { text: groupsLit.raw, sha256: sha256(Buffer.from(groupsLit.raw, "utf8")), value: extractedTopics.ELECTION_TOPIC_GROUPS.value },
    GRADE_DOT: { text: gradeLit.raw, sha256: sha256(Buffer.from(gradeLit.raw, "utf8")), value: extractedTopics.GRADE_DOT.value },
  };

  // 参考表速查的纯函数（原版 ElectionReference.js 组件内嵌;此处逐字提取并冻结 7×24 行星时表）。
  const referenceSrc = readOriginal("components/election/ElectionReference.js").toString("utf8");
  const ringMatch = /const CHALDEAN_HOUR_RING = \[[^\]]*\];/.exec(referenceSrc);
  const hourRulerMatch = /function hourRuler\(weekday, hour1to24\)\{[\s\S]*?\n\}/.exec(referenceSrc);
  if (!ringMatch || !hourRulerMatch) throw new Error("ElectionReference 组件内 hourRuler/CHALDEAN_HOUR_RING 提取失败");
  const extracted = {
    chaldeanHourRing: { text: ringMatch[0], sha256: sha256(Buffer.from(ringMatch[0], "utf8")) },
    hourRuler: { text: hourRulerMatch[0].replace(/\r\n/g, "\n"), sha256: sha256(Buffer.from(hourRulerMatch[0].replace(/\r\n/g, "\n"), "utf8")) },
  };
  const hourRulerFn = new Function("DAY_RULERS", `${ringMatch[0].replace("const", "var")}\n${hourRulerMatch[0]}\nreturn hourRuler;`)(E.PlanetaryHours.DAY_RULERS);

  {
    const { cases, add } = collector();
    const SIGNS = E.Signs.SIGNS, SIGN_ORDER = E.Signs.SIGN_ORDER, PLANETS = E.Planets.PLANETS;
    const norm360 = (x) => ((x % 360) + 360) % 360;
    const signOf = (lon) => SIGN_ORDER[Math.floor(norm360(lon) / 30)];
    const PIDS = ["Sun", "Moon", "Mercury", "Venus", "Mars", "Jupiter", "Saturn", "Uranus", "Neptune", "Pluto", "North Node", "South Node", "Pars Fortuna"];
    const KEY_OF = { Sun: "sun", Moon: "moon", Mercury: "mercury", Venus: "venus", Mars: "mars", Jupiter: "jupiter", Saturn: "saturn", Uranus: "uranus", Neptune: "neptune", Pluto: "pluto", "North Node": "north_node", "South Node": "south_node", "Pars Fortuna": "fortune" };

    // ── 构造盘：以星体黄经 + 上升 + 宗派为入参，派生 /chart Result 形（盘面字段）──
    // 说明：构造的是**输入**（与原版 /chart 同级形状），金标冻结的是原版引擎在该输入上的输出。
    function mkChart(spec){
      const asc = spec.asc;
      const cusps = Array.from({ length: 12 }, (_, i) => norm360(asc + i * 30));
      const houseOf = (lon) => {
        const L = norm360(lon);
        for (let i = 0; i < 12; i += 1) {
          const span = norm360(cusps[(i + 1) % 12] - cusps[i]) || 30;
          if (norm360(L - cusps[i]) < span) return i + 1;
        }
        return 1;
      };
      const lonOf = (id) => spec.bodies[id];
      const objects = [];
      PIDS.forEach((id) => {
        if (lonOf(id) === undefined) return;
        const lon = lonOf(id);
        const o = {
          id, lon, sign: signOf(lon), signlon: Math.round((norm360(lon) % 30) * 100) / 100,
          house: "House" + houseOf(lon), type: id === "Pars Fortuna" ? "Generic" : "Planet",
          movedir: (spec.retro || []).indexOf(KEY_OF[id]) >= 0 ? "Retrograde" : "Direct",
          lonspeed: spec.speeds && spec.speeds[KEY_OF[id]] !== undefined ? spec.speeds[KEY_OF[id]] : (KEY_OF[id] === "moon" ? 13.2 : 1),
          aboveHorizon: !!((spec.aboveHorizon || []).indexOf(KEY_OF[id]) >= 0),
          isPeregrining: !!((spec.peregrine || []).indexOf(KEY_OF[id]) >= 0),
          isVOC: id === "Moon" ? !!spec.moonVoc : false,
          selfDignity: (spec.selfDignity && spec.selfDignity[KEY_OF[id]]) || [],
          dignities: (spec.dignities && spec.dignities[KEY_OF[id]]) || {},
          antisciaPoint: norm360(lon + 180),
          hayyiz: (spec.hayyiz && spec.hayyiz[KEY_OF[id]]) || null,
          joy: !!((spec.joy || []).indexOf(KEY_OF[id]) >= 0),
          ofSect: spec.ofSect && spec.ofSect[KEY_OF[id]] !== undefined ? spec.ofSect[KEY_OF[id]] : null,
          mansion: spec.mansionOf && spec.mansionOf[KEY_OF[id]] ? E.Mansions.mansionOf(lon, "equal_aries0", 2000).name : null,
          degreeGender: spec.degreeGender || null,
          feral: id === "Moon" ? !!spec.feral : false,
          monomoiria: spec.monomoiria || null,
          ninthPart: spec.ninthPart || null,
          darijan: spec.darijan || null,
          stationState: (spec.station || {})[KEY_OF[id]] || null,
          decl: 0,
          ruleHouses: null,
          degreeQuality: (spec.degreeQuality || {})[KEY_OF[id]] || null,
          specialDegree: null,
          score: 0, phase: null, phasisEvent: null, outOfBounds: false, oobDelta: null,
        };
        objects.push(o);
      });
      [["Asc", asc], ["MC", norm360(asc + 270)], ["Desc", norm360(asc + 180)], ["IC", norm360(asc + 90)]].forEach(([id, lon]) => {
        objects.push({ id, lon, sign: signOf(lon), signlon: norm360(lon) % 30, house: "House1", type: "Generic" });
      });
      const houses = [];
      for (let i = 1; i <= 12; i += 1) {
        const cusp = cusps[i - 1];
        houses.push({
          id: "House" + i, lon: cusp, sign: signOf(cusp), signlon: norm360(cusp) % 30,
          ruler: (SIGNS[signOf(cusp)] || {}).domicile, exalt: null,
          planets: objects.filter((o) => o.house === "House" + i && PIDS.indexOf(o.id) >= 0).map((o) => o.id),
        });
      }
      // 相位表（normalAsp）：moiety 平均容许度，快星在后=入相。
      const normalAsp = {};
      const ids = objects.filter((o) => PIDS.indexOf(o.id) >= 0);
      ids.forEach((a) => { normalAsp[a.id] = { Applicative: [], Separative: [], Exact: [], None: [], Obvious: [] }; });
      const SPD = { moon: 13.2, mercury: 1.4, venus: 1.2, sun: 0.9856, mars: 0.52, jupiter: 0.083, saturn: 0.033, uranus: 0.011, neptune: 0.006, pluto: 0.004, north_node: -0.05, south_node: -0.05, fortune: 0.9856 };
      for (let i = 0; i < ids.length; i += 1) {
        for (let j = i + 1; j < ids.length; j += 1) {
          const a = ids[i], b = ids[j];
          const ka = KEY_OF[a.id], kb = KEY_OF[b.id];
          const d = Math.abs(norm360(a.lon - b.lon));
          const sep = Math.min(d, 360 - d);
          const angle = [0, 60, 90, 120, 180].map((x) => ({ x, orb: Math.abs(sep - x) })).sort((p, q) => p.orb - q.orb)[0];
          const orbLimit = (E.AspectData.pairOrb(ka, kb) || 6);
          if (angle.orb > orbLimit) continue;
          const faster = Math.abs(SPD[ka] || 0.5) >= Math.abs(SPD[kb] || 0.5) ? a : b;
          const applying = faster.id === a.id ? norm360(b.lon - a.lon) > norm360(a.lon - b.lon) : false;
          const row = { id: b.id, asp: angle.x, orb: Math.round(angle.orb * 100) / 100 };
          const back = { id: a.id, asp: angle.x, orb: row.orb };
          normalAsp[a.id][applying ? "Applicative" : "Separative"].push(row);
          normalAsp[b.id][applying ? "Separative" : "Applicative"].push(back);
        }
      }
      const chart = {
        isDiurnal: spec.isDiurnal, timerStar: spec.timerStar || "Sun", dayerStar: spec.dayerStar || "Sun",
        objects, houses,
        antiscias: spec.antiscias || { antiscia: [], cantiscia: [] },
        stars: [], fixedStars: [],
        zodiacal: spec.zodiacal || "Tropical", siderealAyanamsa: "", hsys: spec.hsys === undefined ? 0 : spec.hsys,
        nongli: null, dayofweek: spec.dayofweek === undefined ? 6 : spec.dayofweek,
      };
      return {
        chart,
        aspects: { normalAsp, immediateAsp: {}, signAsp: {} },
        receptions: spec.receptions || [],
        mutuals: spec.mutuals || { normal: [], abnormal: [] },
        surround: spec.surround || { attacks: {}, besiegement: [] },
        lots: spec.lots || [],
        isDiurnal: spec.isDiurnal,
        params: { date: spec.date || "2026-10-17", time: "12:00:00", zone: "+08:00", lat: spec.lat || "", lon: spec.lon || "", hsys: 0 },
      };
    }

    const CHARTS = {
      c1: mkChart({ date: "2026-01-01", isDiurnal: true, asc: 12, timerStar: "Sun", dayerStar: "Sun",
        bodies: { Sun: 15, Moon: 100, Mercury: 20, Venus: 50, Mars: 195, Jupiter: 200, Saturn: 300, Uranus: 40, Neptune: 330, Pluto: 210, "North Node": 60, "South Node": 240, "Pars Fortuna": 130 },
        selfDignity: { sun: [], moon: ["trip"], venus: ["ruler"], jupiter: ["ruler"], saturn: ["detriment"], mars: [] },
        aboveHorizon: ["moon", "jupiter", "uranus"], ofSect: { sun: "sect", moon: "sect", jupiter: "sect", venus: "sect", mars: "sect", mercury: "none", saturn: "none" },
        joy: ["mercury"], antiscias: { antiscia: [["Sun", "Jupiter", 0.4]], cantiscia: [] },
        mutuals: { normal: [{ planetA: { id: "Venus", rulerShip: ["ruler"] }, planetB: { id: "Jupiter", rulerShip: ["ruler"] } }], abnormal: [] },
        surround: { attacks: { Mars: { MarsSaturn: [{ id: "Saturn", aspect: "square", delta: 2 }, { id: "Jupiter", aspect: "trine", delta: 1 }], VenusJupiter: [], SunMoon: [], MinDelta: [] } }, besiegement: [] },
        lots: [{ id: "Pars Fortuna", lon: 130, sign: "Leo", signlon: 10 }] }),
      c2: mkChart({ date: "2025-06-15", isDiurnal: false, asc: 200, timerStar: "Moon", dayerStar: "Saturn",
        bodies: { Sun: 84, Moon: 260, Mercury: 90, Venus: 110, Mars: 30, Jupiter: 250, Saturn: 350, Uranus: 55, Neptune: 359, Pluto: 300, "North Node": 150, "South Node": 330, "Pars Fortuna": 300 },
        retro: ["mercury", "jupiter"], speedOfMoon: 11.2, speeds: { moon: 11.2, mercury: -0.9, jupiter: -0.05 },
        selfDignity: { moon: ["ruler"], saturn: ["ruler"], mars: ["detriment"], mercury: ["fall"] },
        peregrine: ["venus"], moonVoc: false, feral: true }),
      c3: mkChart({ date: "2024-02-29", isDiurnal: true, asc: 330, timerStar: "Mercury", dayerStar: "Jupiter",
        bodies: { Sun: 340, Moon: 341, Mercury: 10, Venus: 300, Mars: 100, Jupiter: 40, Saturn: 200, "Pars Fortuna": 20 },
        moonVoc: true, selfDignity: { jupiter: ["ruler", "trip"] }, station: { mercury: "S" } }),
      c4: mkChart({ date: "2027-08-13", isDiurnal: true, asc: 45, timerStar: "Venus", dayerStar: "Friday",
        bodies: { Sun: 140, Moon: 358, Mercury: 150, Venus: 160, Mars: 45, Jupiter: 190, Saturn: 5, Uranus: 100, Neptune: 130, Pluto: 200, "North Node": 20, "South Node": 200, "Pars Fortuna": 60 },
        selfDignity: { mars: ["ruler", "exalt"], venus: ["ruler"], sun: ["ruler"] }, degreeQuality: { moon: "smoky" }, hayyiz: { mars: "Hayyiz", venus: "DemiHayyiz" },
        moonLate: true }),
      c5: mkChart({ date: "1999-12-31", isDiurnal: false, asc: 100, timerStar: "Moon",
        bodies: { Sun: 280, Moon: 300, Mercury: 270, Saturn: 30, Mars: 210, Jupiter: 330, Venus: 260, "Pars Fortuna": 10 },
        retro: ["saturn"], hazard: true }),
      c6: mkChart({ date: "2035-03-21", isDiurnal: true, asc: 0, timerStar: "Sun",
        bodies: { Sun: 0, Moon: 180, Mercury: 60, Venus: 120, Mars: 240, Jupiter: 300, Saturn: 90, "Pars Fortuna": 270 },
        selfDignity: { sun: ["exalt"], moon: ["detriment"], saturn: ["fall"] } }),
      c7: mkChart({ date: "2019-10-04", isDiurnal: false, asc: 275, timerStar: "Mars",
        bodies: { Sun: 190, Moon: 20, Mercury: 185, Venus: 210, Mars: 275, Jupiter: 265, Saturn: 285, Uranus: 30, Neptune: 350, Pluto: 290, "North Node": 100, "South Node": 280, "Pars Fortuna": 330 },
        retro: ["mercury", "mars", "jupiter"], peregrine: ["jupiter"], speeds: { mercury: -1.1, mars: -0.3, jupiter: -0.08 }, moonVoc: false }),
      c8: mkChart({ date: "2028-07-07", isDiurnal: true, asc: 150, timerStar: "Jupiter",
        bodies: { Sun: 105, Moon: 105, Mercury: 80, Venus: 85, Mars: 70, Jupiter: 100, Saturn: 140, Uranus: 45, Neptune: 90, Pluto: 260, "North Node": 190, "South Node": 10, "Pars Fortuna": 170 },
        moonNearFull: true, selfDignity: { mars: ["trip"], jupiter: ["exalt"] },
        antiscias: { antiscia: [["Moon", "Venus", 0.2]], cantiscia: [["Sun", "Saturn", 1.0]] } }),
    };
    const topicIds = Object.keys(E.Topics.TOPIC_MASTER);
    const OPTS = [
      { label: "default", opts: {} },
      { label: "hellenistic", opts: { westSchool: "hellenistic" } },
      { label: "persian", opts: { westSchool: "persian" } },
      { label: "renaissance", opts: { westSchool: "renaissance" } },
    ];
    const projectReport = (j) => ({
      topicId: j.topic.topic_id || j.topic.id,
      westSchool: j.westSchool,
      score: j.overall.score, grade: j.overall.grade, gradeCn: j.overall.gradeCn, headline: j.overall.headline,
      penalty: j.penalty, base: j.base,
      hard_flags: j.hard_flags.map((f) => ({ id: f.id, severity: f.severity, factor: f.factor, message: f.message })),
      sections: j.sections.map((s) => ({ key: s.key, title: s.title, score: s.score, verdict: s.verdict, findings: (s.findings || []).map((f) => f.text_zh || f.message) })),
      topicPack: { passed: j.topicPack.passed, total: j.topicPack.total, notes: j.topicPack.notes, items: j.topicPack.items.map((it) => ({ kind: it.kind, code: it.code, label: it.label, pass: it.pass })) },
      considerations: j.considerations ? { verdict: j.considerations.verdict, verdictCn: j.considerations.verdictCn, hitCount: j.considerations.hitCount, astrologer7th: j.considerations.astrologer7th.map((x) => x.title) } : null,
      timing: j.timing, crisis: j.crisis, recommendations: j.recommendations,
      castMoment: j.castMoment, calibre: j.calibre.summary,
      lots: { hermetic: j.facts.lots.hermetic.map((r) => ({ id: r.id, lon: r.lon, house: r.house })), topical: j.facts.lots.topical.map((r) => ({ id: r.id, lon: r.lon, house: r.house })), topicLotIds: j.facts.topicLotIds },
      essential: E.Dignity.essentialMatrix(j.facts, j.calibre.eff).map((r) => ({ key: r.key, sign: r.sign, score: r.score, domicile: r.domicile, exaltation: r.exaltation, triplicity: r.triplicity, triplicityPart: r.triplicityPart, term: r.term, face: r.face, detriment: r.detriment, fall: r.fall, peregrine: r.peregrine })),
      accidental: E.Dignity.accidentalTable(j.facts, j.calibre.eff).map((r) => ({ key: r.key, total: r.total })),
    });

    Object.entries(CHARTS).forEach(([chartId, chart]) => {
      // 全部 37 用事 × 默认口径（跨年月：八张盘各带不同 params.date/宗派/宫制/逆行组）
      topicIds.forEach((topicId) => {
        add("engine", "runElection", [chartId, topicId, {}], () => {
          const j = E.Engine.runElection(chart, topicId, null, null, {});
          return j ? projectReport(j) : null;
        });
      });
      // 其余三流派 × 代表用事
      OPTS.slice(1).forEach(({ label, opts }) => {
        ["marriage", "business", "surgery", "travel"].forEach((topicId) => {
          add("engine", "runElection", [chartId, topicId, opts, label], () => {
            const j = E.Engine.runElection(chart, topicId, null, null, opts);
            return j ? projectReport(j) : null;
          });
        });
      });
      // 分科专属 opts：买卖方向/护符主星/手术部位/危象日/口径覆盖
      [
        { westSchool: "modern_main", tradeSide: "sell" },
        { westSchool: "modern_main", buySide: "buy", tradeSide: "buy" },
        { westSchool: "modern_main", talismanStar: "venus" },
        { westSchool: "hellenistic", talismanStar: "mars" },
        { westSchool: "modern_main", surgeryPart: "aries", surgeryPartOpposite: true },
        { westSchool: "modern_main", crisisBase: { date: "2026-09-20", moonLon: 0 } },
        { westSchool: "persian", electionParams: { orbProfile: "sign", vocMode: "kenodromia", termsVariant: 3 } },
        { westSchool: "modern_main", electionParams: { bodySet: "classical7", mansionAnchor: "sheratan" } },
      ].forEach((opts, i) => {
        ["marriage", "trade"].forEach((topicId) => {
          add("engine", "runElection", [chartId, topicId, opts, "opts" + i], () => {
            const j = E.Engine.runElection(chart, topicId, null, null, opts);
            return j ? projectReport(j) : null;
          });
        });
      });
    });
    // 含本命合参/时势合参的用例（natalFacts 由构造盘经 buildFacts 真算）
    {
      const elec = CHARTS.c1;
      const natalFacts = E.Facts.buildFacts(CHARTS.c7);
      const mundaneSet = { ingress: E.Facts.buildFacts(CHARTS.c2), newMoon: E.Facts.buildFacts(CHARTS.c3), fullMoon: E.Facts.buildFacts(CHARTS.c4), eclipse: null };
      ["marriage", "business", "surgery", "travel"].forEach((topicId) => {
        add("engine", "runElectionNatal", ["c1", "c7", ["c2", "c3", "c4"], topicId], () => {
          const j = E.Engine.runElection(elec, topicId, natalFacts, mundaneSet, {});
          return {
            natal: j.natal && { available: j.natal.available, notes: (j.natal.notes || []).map((n) => ({ kind: n.kind, pol: n.pol, text: n.text })) },
            mundane: j.mundane && { available: j.mundane.available, notes: (j.mundane.notes || []).map((n) => ({ pol: n.pol, text: n.text })) },
          };
        });
      });
      add("natal", "natalIntegration", ["c7", "c1"], () => E.Natal.natalIntegration(E.Facts.buildFacts(CHARTS.c7), E.Facts.buildFacts(CHARTS.c1), E.Params.electionCalibreDefaults()));
      add("natal", "ageAt", ["1990-05-18 12:00:00", "2026-10-17 12:00:00"], () => E.TimeLords.ageAt("1990-05-18 12:00:00", "2026-10-17 12:00:00"));
      add("natal", "fractionalAge", ["1990-05-18 12:00:00", "2026-10-17 12:00:00"], () => E.TimeLords.fractionalAge("1990-05-18 12:00:00", "2026-10-17 12:00:00"));
      add("natal", "profectionMD", ["1988-02-29 06:30:00", "2026-01-01 00:00:00"], () => E.TimeLords.profectionMD("1988-02-29 06:30:00", "2026-01-01 00:00:00"));
      [0, 5, 11, 12, 29, 30, 41, 60].forEach((age) => {
        add("natal", "profectionHouse", [age], () => E.TimeLords.profectionHouse(age));
        add("natal", "firdariaAt", [age, true], () => E.TimeLords.firdariaAt(age, true));
        add("natal", "firdariaAt", [age, false], () => E.TimeLords.firdariaAt(age, false));
        add("natal", "firdariaSubAt", [age + 0.5, false, "nodes_end"], () => E.TimeLords.firdariaSubAt(age + 0.5, false, "nodes_end"));
      });
      ["aries", "cancer", "libra", "capricorn"].forEach((sg) => [0, 7, 15.4, 30, 60].forEach((age) => {
        add("natal", "zrL1At", [sg, age], () => E.TimeLords.zrL1At(sg, age));
        add("natal", "zrL2At", [sg, age + 0.25], () => E.TimeLords.zrL2At(sg, age + 0.25));
        add("natal", "zrL1AtF", [sg, age + 0.25], () => E.TimeLords.zrL1AtF(sg, age + 0.25));
      }));
      add("mundane", "mundaneIntegration", ["c1"], () => E.Mundane.mundaneIntegration(E.Facts.buildFacts(CHARTS.c1), mundaneSet));
    }

    // ── 红线与用事条件（全部中间量）──
    Object.entries(CHARTS).forEach(([chartId, chart]) => {
      const facts = E.Facts.buildFacts(chart);
      E.Schools.WEST_SCHOOL_ORDER.forEach((sid) => {
        add("flags", "evalHardFlags", [chartId, "marriage", sid], () => E.Flags.evalHardFlags(facts, E.Topics.TOPIC_MASTER.marriage, E.Schools.schoolOf(sid)));
      });
      ["marriage", "business", "surgery", "travel", "talisman", "sailing", "litigation"].forEach((topicId) => {
        const topic = E.Topics.TOPIC_MASTER[topicId];
        add("packs", "evaluateTopicPack", [chartId, topicId], () => E.Packs.evaluateTopicPack(facts, topic, {}));
        add("packs", "evaluateTopicPack", [chartId, topicId, "opts"], () => E.Packs.evaluateTopicPack(facts, topic, { tradeSide: "sell", talismanStar: "venus", surgeryPart: "cancer", surgeryPartOpposite: true }));
      });
      add("scoring", "scoreReport", [chartId], () => {
        const sections = E.Modules.runModules(facts, E.Topics.TOPIC_MASTER.marriage, E.Schools.schoolOf("modern_main"));
        const flags = E.Flags.evalHardFlags(facts, E.Topics.TOPIC_MASTER.marriage, E.Schools.schoolOf("modern_main"));
        return E.Scoring.scoreReport(sections, flags, E.Schools.schoolOf("modern_main"), E.Topics.TOPIC_MASTER.marriage);
      });
      add("modules", "runModules", [chartId], () => E.Modules.runModules(facts, E.Topics.TOPIC_MASTER.marriage, E.Schools.schoolOf("hellenistic")).map((s) => ({ key: s.key, title: s.title, score: s.score, verdict: s.verdict, findings: (s.findings || []).map((f) => ({ polarity: f.polarity, key: f.key, weight: f.weight, text: f.text_zh })) })));
      add("dignityReport", "essentialMatrix", [chartId], () => E.Dignity.essentialMatrix(facts, null));
      add("dignityReport", "accidentalTable", [chartId], () => E.Dignity.accidentalTable(facts, null));
      add("dignityReport", "receptionReport", [chartId], () => E.Dignity.receptionReport(facts));
      add("dignityReport", "bonificationReport", [chartId], () => E.Dignity.bonificationReport(facts));
      add("dignityReport", "facePositions", [chartId], () => E.Dignity.facePositions(facts));
      add("lots", "computeElectionLots", [chartId], () => {
        const lots = E.Lots.computeElectionLots(facts, E.Params.electionCalibreDefaults());
        return { hermetic: lots.hermetic, topical: lots.topical };
      });
      add("lots", "computeElectionLots", [chartId, "schmidt"], () => {
        const lots = E.Lots.computeElectionLots(facts, { ...E.Params.electionCalibreDefaults(), lotsReversal: "schmidt", marriageTradition: "paulus", querentGender: "female", erosConstruction: "valens" });
        return { hermetic: lots.hermetic, topical: lots.topical, topicLotIds: E.Lots.resolveTopicLots(E.Topics.TOPIC_MASTER.marriage, { querentGender: "female", marriageTradition: "paulus", erosConstruction: "valens" }) };
      });
      add("lots", "lotDerivedHouses", [chartId], () => {
        const lots = E.Lots.computeElectionLots(facts, E.Params.electionCalibreDefaults());
        return E.Lots.lotDerivedHouses(facts, lots.byId.fortune ? lots.byId.fortune.lon : null);
      });
      add("considerations", "buildConsiderations", [chartId], () => {
        const c = E.Cons.buildConsiderations(facts, E.Params.electionCalibreDefaults());
        return { verdict: c.verdict, verdictCn: c.verdictCn, hitCount: c.hitCount, lilly: c.lilly.map((x) => ({ key: x.key, hit: x.hit, severity: x.severity, title: x.title, detail: x.detail })), ramesey: c.ramesey.map((x) => ({ key: x.key, hit: x.hit })), bonatti: c.bonatti.map((x) => ({ key: x.key, hit: x.hit })), astrologer7th: c.astrologer7th.map((x) => x.title) };
      });
      add("moon", "resolveMoonVoc", [chartId], () => ["classic", "by_orb", "by_sign_perfect", "by_sign_orb", "kenodromia", "exempt4"].map((vocMode) => ({ vocMode, ...E.Moon.resolveMoonVoc(facts, { vocMode }) })));
      add("moon", "moonReport", [chartId], () => {
        const r = E.Moon.moonReport(facts, {});
        return { voc: r.voc, findings: (r.findings || []).map((f) => ({ key: f.key, polarity: f.polarity, weight: f.weight, text: f.text_zh })) };
      });
      add("radicality", "radicality", [chartId], () => {
        const r = E.Radical.radicality(facts, {});
        return {
          suitable: r.suitable, ascRuler: r.ascRuler, ascEarly: r.ascEarly, ascLate: r.ascLate,
          warnings: (r.warnings || []).map((f) => ({ key: f.key, text: f.text })),
          ok: (r.ok || []).map((t) => (typeof t === "string" ? t : t.text)),
          moleHints: r.moleHints,
        };
      });
      add("radicality", "considerations19", [chartId], () => E.Radical.considerations19(facts, {}));
      add("radicality", "hourAgreementTest", [chartId], () => E.Radical.hourAgreementTest(facts, {}));
      add("radicality", "moleHints", [chartId], () => E.Radical.moleHints(facts));
      add("radicality", "ascRulerKey", [chartId], () => E.Radical.ascRulerKey(facts));
      add("conditions", "planetCondition", [chartId], () => Object.keys(facts.planets).map((k) => ({ k, cond: E.Cond.planetCondition(k, facts, {}) })));
      add("conditions", "isBesieged", [chartId], () => Object.keys(facts.planets).map((k) => ({ k, b: E.Cond.isBesieged(k, facts) })));
      add("reception", "receptionsOf", [chartId], () => Object.keys(facts.planets).map((k) => ({ k, r: E.Recep.receptionsOf(facts, k) })));
      add("aspects", "aspectsOf", [chartId], () => Object.keys(facts.planets).map((k) => ({ k, a: E.Aspects.aspectsOf(facts, k) })));
      add("aspects", "aspectBetween", [chartId], () => [["moon", "mars"], ["sun", "moon"], ["venus", "jupiter"], ["saturn", "mars"]].map(([a, b]) => ({ a, b, x: E.Aspects.aspectBetween(facts, a, b) })));
      add("aspects", "antiscionBetween", [chartId], () => [["sun", "jupiter"], ["moon", "venus"], ["moon", "jupiter"]].map(([a, b]) => ({ a, b, x: E.Aspects.antiscionBetween(facts, a, b) })));
      add("structure", "projectFacts", [chartId], () => {
        const f = facts;
        return {
          meta: f.meta, lons: f.lons,
          houses: Object.fromEntries(Object.entries(f.houses).map(([k, v]) => [k, { sign: v.sign, lon: v.lon, ruler: v.ruler, planets: v.planets }])),
          planets: Object.fromEntries(Object.entries(f.planets).map(([k, v]) => [k, { lon: v.lon, sign: v.sign, house: v.house, angularity: v.angularity, retro: v.retro, speed: v.speed, combustion: v.combustion, orientality: v.orientality, dignityScore: v.dignityScore, peregrine: v.peregrine, isVOC: v.isVOC, aboveHorizon: v.aboveHorizon }])),
        };
      });
    });

    // ── 评分/权重/单点函数（独立于盘）──
    [
      [{ sections: [{ key: "moon", score: 70 }, { key: "asc_ruler", score: 60 }, { key: "x", score: 10 }], flags: [], school: null, topic: null }],
      [{ sections: [{ key: "moon", score: 30 }], flags: [{ id: "moon_square", severity: "high", factor: "moon" }, { id: "moon_slow", severity: "low", factor: "moon" }], school: null, topic: E.Topics.TOPIC_MASTER.marriage }],
      [{ sections: [{ key: "moon", score: 30 }], flags: [{ id: "moon_void_of_course", severity: "critical", factor: "moon" }], school: null, topic: E.Topics.TOPIC_MASTER.marriage }],
      [{ sections: [], flags: [], school: E.Schools.schoolOf("hellenistic"), topic: E.Topics.TOPIC_MASTER.marriage }],
    ].forEach(([arg], i) => add("scoring", "scoreReport#" + i, [i], () => E.Scoring.scoreReport(arg.sections, arg.flags, arg.school, arg.topic)));
    add("scoring", "const", ["WEIGHTS"], () => E.Scoring.WEIGHTS);
    add("scoring", "const", ["GRADE_CN"], () => E.Scoring.GRADE_CN);
    add("scoring", "computePenalty", [], () => E.Scoring.computePenalty([{ id: "a", severity: "critical", factor: "moon" }, { id: "b", severity: "low", factor: "moon" }, { id: "c", severity: "medium", factor: "saturn" }]));
    add("scoring", "stretchBase", [50], () => E.Scoring.stretchBase(50));
    add("scoring", "stretchBase", [40], () => E.Scoring.stretchBase(40));
    add("scoring", "stretchBase", [80], () => E.Scoring.stretchBase(80));
    E.Params.ELECTION_PARAM_SPEC.forEach((spec) => spec.options.forEach((o) => {
      add("params", "resolveElectionParams", [spec.key, o.value], () => {
        const eff = E.Params.resolveElectionParams("modern_main", null, { [spec.key]: o.value });
        return { [spec.key]: eff[spec.key] };
      });
    }));
    E.Schools.WEST_SCHOOL_ORDER.forEach((sid) => {
      add("params", "resolveElectionParams", [sid], () => E.Params.resolveElectionParams(sid, { cazimiOrb: 0.3, vocMode: "by_orb", antiscia: 1 }, null));
      add("params", "calibreSummary", [sid], () => E.Params.calibreSummary(E.Params.resolveElectionParams(sid, null, null)));
    });
    add("params", "calibreOverrideCount", [], () => [
      E.Params.calibreOverrideCount(null),
      E.Params.calibreOverrideCount({ orbProfile: "sign", vocMode: "", termsVariant: null, bodySet: "classical7" }),
    ]);
    add("params", "const", ["electionCalibreDefaults"], () => E.Params.electionCalibreDefaults());
    add("params", "const", ["ELECTION_PARAM_SPEC"], () => E.Params.ELECTION_PARAM_SPEC);
    add("schools", "const", ["WEST_SCHOOLS"], () => E.Schools.WEST_SCHOOLS);
    add("schools", "const", ["WEST_SCHOOL_ORDER"], () => E.Schools.WEST_SCHOOL_ORDER);
    add("schools", "schoolOf", ["nope"], () => E.Schools.schoolOf("nope"));
    add("orb", "const", ["signCongruent"], () => [["aries", "leo", 120], ["aries", "taurus", 30], ["aries", "cancer", 90], ["pisces", "taurus", 60], ["libra", "libra", 0]].map(([a, b, ang]) => E.Orb.signCongruent(a, b, ang)));
    add("orb", "aspectInProfile", [], () => {
      const facts = E.Facts.buildFacts(CHARTS.c1);
      const x = { other: "mars", angle: 90, orb: 6 };
      return ["modern", "moiety", "sign"].map((p) => ({ p, hit: E.Orb.aspectInProfile(x, "moon", facts, p) }));
    });
    add("orb", "filterAspects", [], () => {
      const facts = E.Facts.buildFacts(CHARTS.c1);
      const list = E.Aspects.aspectsOf(facts, "moon");
      return ["modern", "moiety", "sign"].map((p) => ({ p, kept: E.Orb.filterAspects(list, "moon", facts, p).length }));
    });
    // ── 候选日评分/排名（消去法）──
    {
      const stubDt = (day) => ({
        month: 10, date: day, hour: 9, minute: 0, ad: 1, zone: "+08:00",
        clone() { return stubDt(day); },
        addDate(n) { return stubDt(day + n); },
        setTime(h, m, s) { return stubDt(day); },
      });
      add("workflow", "generateCandidates", ["hours"], () => E.Workflow.generateCandidates(stubDt(17), "hours", { startHour: 6, endHour: 22 }).map((c) => c.label));
      add("workflow", "generateCandidates", ["days"], () => E.Workflow.generateCandidates(stubDt(17), "days", { days: 14 }).map((c) => c.label));
      add("workflow", "rankResults", [], () => E.Workflow.rankResults([
        { label: "a", score: 55, crit: 0, high: 1, idx: 2 }, { label: "b", score: 55, crit: 0, high: 0, idx: 5 },
        { label: "c", score: 61, crit: 1, high: 0, idx: 1 }, null, { label: "d", score: 0, crit: 3, high: 2, idx: 0 },
      ]).map((r) => r.label));
      add("workflow", "buildScanRecommendation", [], () => E.Workflow.buildScanRecommendation([{ label: "10:00", score: 66, grade: "不错", crit: 0, high: 1 }]));
      add("workflow", "buildScanRecommendation", ["empty"], () => E.Workflow.buildScanRecommendation([]));
    }
    // ── AI 快照文本 ──
    Object.entries(CHARTS).forEach(([chartId, chart]) => {
      add("snapshot", "buildElectionSnapshot", [chartId], () => {
        const j = E.Engine.runElection(chart, "marriage", null, null, {});
        return E.Snap.buildElectionSnapshot(j, {});
      });
    });
    add("snapshot", "buildElectionSnapshot", ["c1", "withReturns"], () => {
      const j = E.Engine.runElection(CHARTS.c1, "trade", null, null, { tradeSide: "sell" });
      return E.Snap.buildElectionSnapshot(j, {
        returnSet: {
          solar: { momentStr: "2026-01-01 03:12:00", facts: E.Facts.buildFacts(CHARTS.c2) },
          lunar: { momentStr: "2025-12-30 08:40:00", facts: E.Facts.buildFacts(CHARTS.c4) },
        },
        pdHits: [{ date: "2026-01-05", deltaDays: 4, significator: "ASC", promissor: "Sun", method: "Ptolemy" }],
      });
    });
    add("snapshot", "judgeReturnFacts", [], () => {
      const ret = { momentStr: "2026-01-01 03:12:00", facts: E.Facts.buildFacts(CHARTS.c2) };
      return E.ReturnCharts.judgeReturnFacts("日返", ret);
    });
    add("snapshot", "judgeReturnFacts", ["null"], () => E.ReturnCharts.judgeReturnFacts("月返", null));

    // ── 参考表查表（ElectionReference 速查 = 单一真值数据模块）──
    add("ref", "table", ["EGYPTIAN_TERMS"], () => E.DignityData.EGYPTIAN_TERMS);
    add("ref", "table", ["PTOLEMAIC_TERMS"], () => E.DignityData.PTOLEMAIC_TERMS);
    add("ref", "table", ["TETRABIBLOS_TERMS"], () => E.DignityData.TETRABIBLOS_TERMS);
    add("ref", "table", ["FACES"], () => E.DignityData.FACES);
    add("ref", "table", ["CHALDEAN_TERMS_DAY"], () => E.Hellenistic.CHALDEAN_TERMS_DAY);
    add("ref", "table", ["CHALDEAN_TERMS_NIGHT"], () => E.Hellenistic.CHALDEAN_TERMS_NIGHT);
    add("ref", "table", ["SIGN_EN"], () => E.Hellenistic.SIGN_EN);
    add("ref", "table", ["LUNAR_MANSIONS"], () => E.Mansions.LUNAR_MANSIONS);
    add("ref", "table", ["MANSION_ELECTION_SETS"], () => E.Mansions.MANSION_ELECTION_SETS);
    add("ref", "table", ["TOPIC_MANSION_MAP"], () => E.Mansions.TOPIC_MANSION_MAP);
    add("ref", "table", ["FIXED_STARS_BEHENIAN"], () => E.Stars.FIXED_STARS.filter((s) => s.behenian));
    add("ref", "table", ["FIXED_STARS"], () => E.Stars.FIXED_STARS);
    add("ref", "table", ["EGYPTIAN_DAYS"], () => E.Egyptian.EGYPTIAN_DAYS);
    add("ref", "table", ["DAY_RULERS"], () => E.PlanetaryHours.DAY_RULERS);
    add("ref", "table", ["PLANETARY_HOURS"], () => E.PlanetaryHours.PLANETARY_HOURS);
    add("ref", "table", ["THEMA_MUNDI"], () => E.Thema.THEMA_MUNDI);
    add("ref", "table", ["THEMA_MUNDI_ASPECT_LESSONS"], () => E.Thema.THEMA_MUNDI_ASPECT_LESSONS);
    add("ref", "table", ["THEMA_MUNDI_NOTES"], () => E.Thema.THEMA_MUNDI_NOTES);
    add("ref", "table", ["DECAN_IMAGES_AGRIPPA"], () => E.Decan.DECAN_IMAGES_AGRIPPA);
    add("ref", "table", ["TOPIC_MASTER"], () => E.Topics.TOPIC_MASTER);
    add("ref", "table", ["CAST_MOMENTS"], () => E.Cast.CAST_MOMENTS);
    add("ref", "table", ["PLANET_ORB"], () => E.AspectData.PLANET_ORB);
    add("ref", "table", ["ELECTION_ORBS"], () => E.AspectData.ELECTION_ORBS);
    add("ref", "table", ["ASPECTS"], () => E.AspectData.ASPECTS);
    add("ref", "table", ["SIGNS"], () => Object.fromEntries(Object.entries(SIGNS).map(([k, v]) => [k, { cn: v.cn, element: v.element, domicile: v.domicile, body_parts: v.body_parts, direction: v.direction }])));
    add("ref", "table", ["PLANETS"], () => PLANETS);
    add("ref", "table", ["BODY_PARTS"], () => SIGN_ORDER.map((sg) => ({ sg, parts: E.BodyParts.bodyPartsOf(sg), deg: E.BodyParts.degreePosition(15.5), side: E.BodyParts.moleSide(SIGNS[sg].gender), front: E.BodyParts.moleFrontBack(true) })));

    // 表驱动的逐项查表（三系界 · 36 面 · 28 宿 · 行星时 7×24 · 埃及凶日 · Behenian 护符）
    SIGN_ORDER.forEach((sg, i) => {
      add("ref", "termsRow", [sg], () => ({
        egyptian: E.DignityData.EGYPTIAN_TERMS[sg], ptolemaic: E.DignityData.PTOLEMAIC_TERMS[sg],
        tetrabiblos: E.DignityData.TETRABIBLOS_TERMS[sg], faces: E.DignityData.FACES[sg].map((p) => PLANETS[p] ? PLANETS[p].cn : p),
        chaldeanDay: E.Hellenistic.CHALDEAN_TERMS_DAY[E.Hellenistic.SIGN_EN[i]],
        chaldeanNight: E.Hellenistic.CHALDEAN_TERMS_NIGHT[E.Hellenistic.SIGN_EN[i]],
      }));
      [0, 4.9, 5, 14.9, 15, 25, 29.9].forEach((lon) => {
        add("ref", "termFaceAt", [lon, sg], () => ({ term0: E.DignityData.termRulerAt(lon, 0), term1: E.DignityData.termRulerAt(lon, 1), term2: E.DignityData.termRulerAt(lon, 2), term3: E.DignityData.termRulerAt(lon, 3), face: E.DignityData.faceAt(lon), trip: E.DignityData.triplicityRulers(SIGNS[sg].element, "dorothean"), tripP: E.DignityData.triplicityRulers(SIGNS[sg].element, "ptolemaic") || null }));
      });
    });
    [0, 12.857, 13, 51.4, 180, 359.9].forEach((lon) => add("ref", "mansionOf", [lon], () => E.Mansions.mansionOf(lon, "equal_aries0", 2000)));
    [0, 12.857, 100, 359.9].forEach((lon) => add("ref", "mansionOfSheratan", [lon], () => E.Mansions.mansionOf(lon, "sheratan", 2026)));
    [0, 1, 2, 3, 4, 5, 6].forEach((wd) => Array.from({ length: 24 }, (_, h) => h + 1).forEach((h) => {
      add("ref", "hourRuler", [wd, h], () => hourRulerFn(wd, h));
    }));
    [[1995, 1, 1], [2026, 3, 21], [2024, 2, 29], [2026, 12, 7], [1900, 5, 3]].forEach(([y, m, d]) => add("ref", "starLonAt", [y, m, d], () => ({ algol: E.Stars.starLonAt(45.5, y), sirius: E.Stars.starLonAt(103, y) })));
    add("ref", "starOrbFor", [], () => E.Stars.FIXED_STARS.slice(0, 6).map((s) => ({ n: s.name_en, orb1: E.Stars.starOrbFor(s, { fixedStarOrb: 1 }), orbSchool: E.Stars.starOrbFor(s, { fixedStarOrbMode: "school" }) })));
    [["2026-01-01"], ["2026-12-25"], ["2024-03-01"], ["1999-12-31"], ["2026-08-30"]].forEach(([ds]) => add("ref", "isEgyptianDay", [ds], () => E.Egyptian.isEgyptianDay(ds)));
    add("ref", "fertilityOf", [], () => SIGN_ORDER.map((sg) => ({ sg, f: E.Fertility.fertilityOf(sg) })));
    add("ref", "castMoment", [], () => topicIds.map((t) => ({ t, m: E.Cast.castMoment(t) })));
    add("ref", "agrippaFaceImage", [], () => SIGN_ORDER.flatMap((sg) => [0, 1, 2].map((fi) => ({ sg, fi, img: E.Decan.agrippaFaceImage(sg, fi) }))));
    add("ref", "decanImageAt", [], () => [[0, 0], [0, 15], [3, 11.5], [9, 29.9]].map(([sgIdx, deg]) => ({ sgIdx, deg, decan: (() => { const sg = SIGN_ORDER[sgIdx]; return E.Decan.decanImageAt(sg, deg); })() })));
    add("ref", "paransAt", [], () => {
      const bodies = [
        { key: "sun", cn: "太阳", lon: 15, lat: 0 },
        { key: "moon", cn: "月亮", lon: 100, lat: 5 },
        { key: "jupiter", cn: "木星", lon: 200, lat: -1 },
      ];
      const stars = E.Stars.FIXED_STARS.slice(0, 6).map((s) => ({ name_cn: s.name_cn, lon: s.lon_1995, dec: s.declination, avoid: !!(s.election && s.election.avoid), meaning: s.meaning }));
      return E.Parans.paransAt(39.9, bodies, stars, 2);
    });
    add("ref", "eclToEq", [], () => [[0, 0], [90, 0], [15, 1.5], [180, -2]].map(([lon, lat]) => E.Parans.eclToEq(lon, lat)));
    add("ref", "riseHourAngle", [], () => [[39.9, 23.4], [39.9, -23.4], [70, 80], [0, 0]].map(([lat, dec]) => E.Parans.riseHourAngle(lat, dec)));
    add("ref", "axisLstDeg", [], () => [[15, 10, 39.9], [180, -20, 39.9]].map(([ra, dec, lat]) => E.Parans.axisLstDeg(ra, dec, lat)));

    summary.election = cases.length;
    const out = {
      schema: "election-original-source-oracle/v1",
      meta: {
        basis: "原版 astrostudyui/src 未改动 JS（divination/election + engine/data 闭包）经 esbuild 独立执行；moment / services/astro / mundane.momentPipeline（后端链路）以 fail-closed stub 顶替，本批金标不含任何后端链路。构造盘（cases 引用的 charts）为**输入数据**，金标冻结的是原版引擎在该输入上的输出。",
        originalRoot: "Horosa-Web-App-comprehensively-improved-Windows/local/workspace/Horosa-Web-55c75c5b088252fbd718afeffa6d5bcb59254a0c/astrostudyui/src",
        headerBegin: "/* [vendored-election]",
        bodyMark: BODY_MARK,
        testFile: "web/tests/election-original-source-parity.test.ts",
        files: electionFiles,
        shims: Object.keys(electionShims),
        reusedVendored: ["divination/data/signs.js", "divination/data/planets.js", "divination/data/dignities.js", "divination/data/hellenisticData.js", "divination/data/houseMeanings.js", "divination/engine/utils.js", "divination/engine/chartFacts.js", "divination/engine/almuten.js", "utils/classicalChartGlobals.js"],
        extracted: {
          chaldeanHourRing: { source: "components/election/ElectionReference.js", text: extracted.chaldeanHourRing.text, sha256: extracted.chaldeanHourRing.sha256 },
          hourRuler: { source: "components/election/ElectionReference.js", text: extracted.hourRuler.text, sha256: extracted.hourRuler.sha256 },
          electionMain: electionTopicsMeta,
        },
        topicIds,
        realOriginalModules: true,
        caseCount: cases.length,
      },
      charts: Object.fromEntries(Object.entries(CHARTS).map(([k, v]) => [k, v])),
      cases,
    };
    fs.writeFileSync(ELECTION_FIXTURE, JSON.stringify(out));
    console.log("ELECTION", cases.length, "cases;", Object.keys(electionFiles).length, "vendored files;", topicIds.length, "topics;", Object.keys(CHARTS).length, "charts");
  }
}

main().catch((error) => { console.error(error); process.exitCode = 1; });
