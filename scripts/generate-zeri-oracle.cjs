// 择日（zeri）十技法引擎：vendored 文件生成 + 原版金标冻结。
//
// 原版链路（星阙 Windows astrostudyui）：
//   分册宿主 components/zeri/{ZeriMain,ZeriHostEntry,ZeriRowBadge,ZeriMiniPanPopup,
//     ConditionBuilderModal,ConditionParamsForm,zeriCaseRestore}.js
//   本批五分册 components/zeri/{TianxingElectionMain,QimenZeriMain+QimenZeriWorkbench,
//     HuangliZeriMain+HuangliZeriWorkbench,BaziZeriMain+BaziZeriWorkbench,
//     TaiyiZeriMain+TaiyiZeriWorkbench}.js
//   引擎 divination/zeri/ 全量 38 件（十技法 conditionTypes/ScanEngine/Snapshot 全在内）
//   → 共享依赖：utils/{baziLunarLocal,baziShenShaLocal,baziWuxing,baziFenYe,baziGejuYongShen,
//     baziMangPai,lunarDomainGuard,beijingTimeShift,localNongliAdapter,zeriSnapshotPrefs,
//     constants,dateStrSafe,dayBoundary,safeStorage,astroAiSnapshot}.js、constants/{AstroText,
//     AstroConst,ZWConst}.js、components/dunjia/*、components/taiyi/*、components/lrzhan/
//     LiuRengMain.js（React 组件→纯函数区段逐字切片）、components/liureng/LRConst.js、
//     components/ziwei/*、components/guolao/guolaoData.js、components/calendar/*、
//     services/electionScan.js（后端）
//
// 本脚本：
//   ① 把择日引擎全量 + 缺失依赖闭包按「正文逐字 + 仅声明变更」复制到 web/src/platform/zeri/；
//      本仓既有且已由各自批次逐字验证的副本（astroClassical 占星类、qimen、taiyi、liureng、
//      calendar、suzhan、yizhangjing）不重复落盘，只把归一化目标指向它们（单一真值来源，
//      归一化逐条登记）。
//   ② 后端/React 链路：services/electionScan 等 → fail-closed shim（取用即显式报「需后端」；
//      测试期经 globalThis.__HOROSA_ZERI_SCAN_FETCH__ 注入确定性桩）；utils/astroAiSnapshot
//      未随包 → fail-closed shim（tianxingSnapshot 内 try/catch 包住，缺段不产）；
//      components/lrzhan/LiuRengMain.js（React 组件）→ 按函数/常量逐字切片为 liurengMainCore.js
//      并登记每片 sha256。
//   ③ 用 esbuild 直接执行**未改动的原版模块**冻结金标（后端模块以确定性桩替换，见 meta.stubbed）：
//      各分册条件类型编译/校验/摘要、intervalOps 切段拼接、scanOrchestrator 分段编排、
//      十技法 ScanEngine 逐时辰/逐日扫描（多条件树 × 多时段 × 边界 × 流派开关）、
//      Snapshot 快照全文、hourlyScanEngine 墙钟换算、schemeStore 方案库（storage 桩）。
//
// 运行：node scripts/generate-zeri-oracle.cjs
// 产出：① web/src/platform/zeri/**（vendored + 生成产物 + shims）
//      ② web/tests/fixtures/zeri-original-source-oracle.json（sha256 + 金标 cases；.gitignore 覆盖，勿 git add）
"use strict";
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
const ZERI_OUT = path.join(repoRoot, "web", "src", "platform", "zeri");
const FIXTURE = path.join(repoRoot, "web", "tests", "fixtures", "zeri-original-source-oracle.json");
const SCRATCH = path.join(repoRoot, "web", "scratch", "zeri-oracle");

const HEADER = "/* [vendored-zeri]";
const BODY_MARK = "// ── vendored-body-begin ──\r\n";
const eol = (s) => String(s).replace(/\r?\n/g, "\r\n");
const sha256 = (buf) => crypto.createHash("sha256").update(buf).digest("hex");
const readOriginal = (rel) => fs.readFileSync(path.join(SRC, rel.split("/").join(path.sep)));
const readOriginalText = (rel) => readOriginal(rel).toString("utf8");
const existsOriginal = (rel) => fs.existsSync(path.join(SRC, rel.split("/").join(path.sep)));

// ─────────────────────── 文件清单 ───────────────────────
const ZERI_ENGINE_SOURCES = [
  "divination/zeri/baziZeriConditionTypes.js",
  "divination/zeri/baziZeriScanEngine.js",
  "divination/zeri/baziZeriSnapshot.js",
  "divination/zeri/conditionFieldCheck.js",
  "divination/zeri/conditionGlyph.js",
  "divination/zeri/conditionTypes.js",
  "divination/zeri/hourlyScanEngine.js",
  "divination/zeri/huangliZeriConditionTypes.js",
  "divination/zeri/huangliZeriScanEngine.js",
  "divination/zeri/huangliZeriSnapshot.js",
  "divination/zeri/indiaZeriConditionTypes.js",
  "divination/zeri/indiaZeriSnapshot.js",
  "divination/zeri/intervalOps.js",
  "divination/zeri/liurengGodsData.js",
  "divination/zeri/liurengLocal.js",
  "divination/zeri/liurengZeriConditionTypes.js",
  "divination/zeri/liurengZeriScanEngine.js",
  "divination/zeri/liurengZeriSnapshot.js",
  "divination/zeri/qimenConditionTypes.js",
  "divination/zeri/qimenScanEngine.js",
  "divination/zeri/qimenZeriSnapshot.js",
  "divination/zeri/qizhengZeriConditionTypes.js",
  "divination/zeri/qizhengZeriSnapshot.js",
  "divination/zeri/sanshiOptionSplit.js",
  "divination/zeri/sanshiZeriConditionTypes.js",
  "divination/zeri/sanshiZeriScanEngine.js",
  "divination/zeri/sanshiZeriSnapshot.js",
  "divination/zeri/scanOrchestrator.js",
  "divination/zeri/schemeStore.js",
  "divination/zeri/taiyiZeriConditionTypes.js",
  "divination/zeri/taiyiZeriScanEngine.js",
  "divination/zeri/taiyiZeriSnapshot.js",
  "divination/zeri/tianxingSnapshot.js",
  "divination/zeri/zeriCoverageMap.js",
  "divination/zeri/zeriExplainText.js",
  "divination/zeri/ziweiZeriConditionTypes.js",
  "divination/zeri/ziweiZeriScanEngine.js",
  "divination/zeri/ziweiZeriSnapshot.js",
];

// 依赖闭包（原版路径 → 本批逐字随包，落 platform/zeri/ 同名/或 tables/）
// 清单=引擎闭包可达且仓库无逐字副本者（可达性复算：从 38 件引擎出发沿 './' import 走；
// 见 writeVendoredFiles 的落盘自检）。
const FRESH_DEP_SOURCES = [
  "utils/baziLunarLocal.js",
  "utils/baziShenShaLocal.js",
  "utils/baziWuxing.js",
  "utils/baziFenYe.js",
  "utils/baziGejuYongShen.js",
  "utils/baziTiaoHou.js",
  "utils/baziZaGe.js",
  "utils/baziMangPai.js",
  "utils/lunarDomainGuard.js",
  "utils/beijingTimeShift.js",
  "utils/localNongliAdapter.js",
  "utils/zeriSnapshotPrefs.js",
  "utils/constants.js",
  "utils/dispositorChain.js",
  "divination/data/egyptianGods.js",
  "components/ziwei/ZiweiCalc.js",
  "components/ziwei/ziweiCore.js",
  "components/ziwei/ziweiPatterns.js",
  "components/ziwei/ziweiOptions.js",
  "components/ziwei/ziweiSchools.js",
  "components/ziwei/data/ziweiTables.js",
  "components/taiyi/TaiYiCalc.js",
  "constants/ZWConst.js",
];

// JSON 数据表（ziwei）：逐字复制到 platform/zeri/tables/
const JSON_TABLE_SOURCES = [
  "components/ziwei/data/tables/ziweistarsmain.json",
  "components/ziwei/data/tables/ziweiyeargan.json",
  "components/ziwei/data/tables/ziweiyearzi.json",
  "components/ziwei/data/tables/ziweimonth.json",
  "components/ziwei/data/tables/ziweitimezi.json",
  "components/ziwei/data/tables/ziweihuolin.json",
  "components/ziwei/data/tables/ziweismallstars.json",
  "components/ziwei/data/tables/ziweijiang.json",
  "components/ziwei/data/tables/ziweizu.json",
  "components/ziwei/data/tables/ziweidou.json",
  "components/ziwei/data/tables/ziweixiaoxian.json",
  "components/ziwei/data/tables/ziweistarlight.json",
  "components/ziwei/data/tables/ziweistarlight_quanshu.json",
  "components/ziwei/data/tables/ziweistarlight_quanshu_full.json",
  "components/ziwei/data/tables/ziweige.json",
  "components/ziwei/data/tables/ziweiliuchangqu.json",
];

// 本仓既有副本复用（原版路径 → 从 platform/zeri/ 出发的相对路径）。
// 证据：各自批次的 parity 测试/fixture（meta.reused 记原版 sha 与仓库副本 sha）。
const REUSE = {
  "constants/AstroText.js": "../../renderers/astroClassical/astroText.js",
  "constants/AstroConst.js": "../../renderers/astroClassical/astroConst.js",
  "utils/safeStorage.js": "../../renderers/astroClassical/safeStorage.js",
  "divination/data/signs.js": "../../renderers/astroClassical/signs.js",
  "divination/engine/utils.js": "../../renderers/astroClassical/chartUtils.js",
  "utils/dateStrSafe.js": "../qimen/dateStrSafe.js",
  "utils/dayBoundary.js": "../yizhangjing/dayBoundary.js",
  "components/dunjia/DunJiaCalc.js": "../qimen/DunJiaCalc.js",
  "components/dunjia/DunJiaFaCalc.js": "../qimen/DunJiaFaCalc.js",
  "components/dunjia/DunJiaBaGongRules.js": "../qimen/DunJiaBaGongRules.js",
  "components/dunjia/DunJiaFaDoc.js": "../qimen/DunJiaFaDoc.js",
  "components/taiyi/core/TaiYiCore.js": "../taiyi/TaiYiCore.js",
  "components/taiyi/core/taiyiGeju.js": "../taiyi/taiyiGeju.js",
  "components/taiyi/core/taiyiDuanfa.js": "../taiyi/taiyiDuanfa.js",
  "components/taiyi/core/taiyiShuli.js": "../taiyi/taiyiShuli.js",
  "components/taiyi/core/taiyiNayin.js": "../taiyi/taiyiNayin.js",
  "components/taiyi/core/taiyiSchool.js": "../taiyi/taiyiSchool.js",
  "components/liureng/LRConst.js": "../liureng/LRConst.js",
  "components/calendar/huangliDay.js": "../calendar/huangliDay.js",
  "components/calendar/tongshuData.js": "../calendar/tongshuData.js",
  "components/calendar/tongshu/donggong.js": "../calendar/tongshu/donggong.js",
  "components/calendar/tongshu/wutu.js": "../calendar/tongshu/wutu.js",
  "components/calendar/tongshu/qimenDieShu.js": "../calendar/tongshu/qimenDieShu.js",
  "components/calendar/tongshu/sanyuanLiexiu.js": "../calendar/tongshu/sanyuanLiexiu.js",
  "components/calendar/tongshu/xuankong.js": "../calendar/tongshu/xuankong.js",
  "components/guolao/guolaoData.js": "../suzhan/guolaoData.js",
};
// 仓库副本校验（生成期硬验：相等 = 逐字复用；不等 = 记入 meta.reused 的 note，由各自批次 fixture 背书）
const REUSE_REPO_PATH = {
  "constants/AstroText.js": "web/src/renderers/astroClassical/astroText.js",
  "constants/AstroConst.js": "web/src/renderers/astroClassical/astroConst.js",
  "utils/safeStorage.js": "web/src/renderers/astroClassical/safeStorage.js",
  "divination/data/signs.js": "web/src/renderers/astroClassical/signs.js",
  "divination/engine/utils.js": "web/src/renderers/astroClassical/chartUtils.js",
  "utils/dateStrSafe.js": "web/src/platform/qimen/dateStrSafe.js",
  "utils/dayBoundary.js": "web/src/platform/yizhangjing/dayBoundary.js",
  "components/dunjia/DunJiaCalc.js": "web/src/platform/qimen/DunJiaCalc.js",
  "components/dunjia/DunJiaFaCalc.js": "web/src/platform/qimen/DunJiaFaCalc.js",
  "components/dunjia/DunJiaBaGongRules.js": "web/src/platform/qimen/DunJiaBaGongRules.js",
  "components/dunjia/DunJiaFaDoc.js": "web/src/platform/qimen/DunJiaFaDoc.js",
  "components/taiyi/core/TaiYiCore.js": "web/src/platform/taiyi/TaiYiCore.js",
  "components/taiyi/core/taiyiGeju.js": "web/src/platform/taiyi/taiyiGeju.js",
  "components/taiyi/core/taiyiDuanfa.js": "web/src/platform/taiyi/taiyiDuanfa.js",
  "components/taiyi/core/taiyiShuli.js": "web/src/platform/taiyi/taiyiShuli.js",
  "components/taiyi/core/taiyiNayin.js": "web/src/platform/taiyi/taiyiNayin.js",
  "components/taiyi/core/taiyiSchool.js": "web/src/platform/taiyi/taiyiSchool.js",
  "components/liureng/LRConst.js": "web/src/platform/liureng/LRConst.js",
  "components/calendar/huangliDay.js": "web/src/platform/calendar/huangliDay.js",
  "components/calendar/tongshuData.js": "web/src/platform/calendar/tongshuData.js",
  "components/calendar/tongshu/donggong.js": "web/src/platform/calendar/tongshu/donggong.js",
  "components/calendar/tongshu/wutu.js": "web/src/platform/calendar/tongshu/wutu.js",
  "components/calendar/tongshu/qimenDieShu.js": "web/src/platform/calendar/tongshu/qimenDieShu.js",
  "components/calendar/tongshu/sanyuanLiexiu.js": "web/src/platform/calendar/tongshu/sanyuanLiexiu.js",
  "components/calendar/tongshu/xuankong.js": "web/src/platform/calendar/tongshu/xuankong.js",
  "components/guolao/guolaoData.js": "web/src/platform/suzhan/guolaoData.js",
};

// 后端链路 → fail-closed shim（取用即显式报「需后端」；测试期可经 globalThis 钩子注入确定性桩）
const SHIMS = {
  "services/electionScan.js": { target: "./shims/electionScan.js", kind: "backend" },
  "utils/request.js": { target: "./shims/request.js", kind: "backend" },
  "integrations/kentang/serviceRoot.js": { target: "./shims/kentangServiceRoot.js", kind: "backend" },
  "utils/kentangCache.js": { target: "./shims/kentangCache.js", kind: "backend" },
  "utils/astroAiSnapshot.js": { target: "./shims/astroAiSnapshot.js", kind: "unported" },
};

// 拆解产物（React 组件纯函数区段逐字切片）
const EXTRACTED_FILES = {
  "liurengMainCore.js": {
    sources: ["components/lrzhan/LiuRengMain.js"],
    imports: [
      "import * as AstroConst from '../../renderers/astroClassical/astroConst.js';",
      "import * as LRConst from '../liureng/LRConst.js';",
      "import { normalizeLiuRengJiangName } from '../liureng/LRShenJiangDoc.js';",
      "import { resolveLiuRengTwelvePanStyle } from '../liureng/LRPanStyle.js';",
      "import ChuangChart from '../liureng/ChuangChart.js';",
    ],
  },
};

// ─────────────────────── 归一化 ───────────────────────
const occurrences = (text, needle) => {
  if (!needle) return 0;
  let n = 0;
  let at = text.indexOf(needle);
  while (at >= 0) {
    n += 1;
    at = text.indexOf(needle, at + needle.length);
  }
  return n;
};

function resolveOriginalSpec(fromRel, spec) {
  const joined = path.posix.normalize(path.posix.join(path.posix.dirname(fromRel), spec));
  const candidates = [joined, `${joined}.js`, `${joined}.jsx`, `${joined}.json`, path.posix.join(joined, "index.js")];
  for (const candidate of candidates) {
    if (existsOriginal(candidate)) return candidate;
  }
  return null;
}

/** 单文件归一化：仅改 import/export 的模块路径字符串；逐条登记可逆 sub。 */
function normalizationPlan(sourceRel, text) {
  const ops = [];
  let work = eol(text);
  const specs = new Set();
  const re = /(?:from|import)\s+'([^']+)'/g;
  let m = re.exec(work);
  while (m) {
    specs.add(m[1]);
    m = re.exec(work);
  }
  if (/from\s+"/.test(work)) throw new Error(`${sourceRel}: 双引号 import 未预期`);
  for (const spec of specs) {
    if (!spec.startsWith(".")) continue; // npm 包（lunar-javascript 等）原样
    const canonical = resolveOriginalSpec(sourceRel, spec);
    if (!canonical) throw new Error(`${sourceRel}: 无法解析 import ${spec}`);
    const base = path.posix.basename(canonical);
    let target;
    if (Object.prototype.hasOwnProperty.call(REUSE, canonical)) target = REUSE[canonical];
    else if (Object.prototype.hasOwnProperty.call(SHIMS, canonical)) target = SHIMS[canonical].target;
    else if (canonical === "components/lrzhan/LiuRengMain.js") target = "./liurengMainCore.js";
    else if (JSON_TABLE_SOURCES.includes(canonical)) target = `./tables/${base}`;
    else target = spec.endsWith(".json") ? `./tables/${base}` : `./${base}`;
    if (`'${spec}'` === `'${target}'`) continue;
    const count = occurrences(work, `'${spec}'`);
    if (!count) throw new Error(`${sourceRel}: spec ${spec} 计数为 0`);
    ops.push({ op: "sub", from: `'${spec}'`, to: `'${target}'`, count, canonical, target });
    work = work.split(`'${spec}'`).join(`'${target}'`);
  }
  return { ops, body: work };
}

// ─────────────────────── 生成：vendored 文件 ───────────────────────
function writeVendoredFiles() {
  const files = {};
  const fresh = [...ZERI_ENGINE_SOURCES, ...FRESH_DEP_SOURCES];
  fs.mkdirSync(ZERI_OUT, { recursive: true });
  fs.mkdirSync(path.join(ZERI_OUT, "tables"), { recursive: true });
  for (const source of fresh) {
    const name = path.posix.basename(source);
    const originalBytes = readOriginal(source);
    const originalText = originalBytes.toString("utf8");
    const plan = normalizationPlan(source, originalText);
    const body = plan.body;
    if (occurrences(body, "require(") > 0) throw new Error(`${name}: 归一化后仍残留 require(`);
    const header = eol([
      `${HEADER} 星阙原版逐字移植（Windows Horosa-Web）`,
      ` * 原版路径: ${source}`,
      ` * 原版 sha256: ${sha256(originalBytes)}`,
      ` * 归一化 ${plan.ops.length} 处声明变更（仅 import/export 模块路径改写，逐条可逆），逐条见`,
      ` *   web/tests/fixtures/zeri-original-source-oracle.json（meta.files["${name}"].normalizations）`,
      ` * 正文与原版逐字一致；还原校验: web/tests/zeri-original-source-parity.test.ts`,
      ` */`,
    ].join("\n"));
    const vendored = header + BODY_MARK + body;
    fs.writeFileSync(path.join(ZERI_OUT, name), Buffer.from(vendored, "utf8"));
    files[name] = {
      source,
      kind: "js",
      originalSha256: sha256(originalBytes),
      vendoredSha256: sha256(Buffer.from(vendored, "utf8")),
      normalizations: plan.ops.map(({ op, from, to, count }) => ({ op, from, to, count })),
      importTargets: plan.ops.map(({ canonical, target }) => ({ canonical, target })),
    };
  }
  const tables = {};
  for (const source of JSON_TABLE_SOURCES) {
    const name = path.posix.basename(source);
    const originalBytes = readOriginal(source);
    fs.writeFileSync(path.join(ZERI_OUT, "tables", name), originalBytes);
    tables[`tables/${name}`] = {
      source,
      kind: "json",
      originalSha256: sha256(originalBytes),
      vendoredSha256: sha256(originalBytes),
      normalizations: [],
      importTargets: [],
    };
  }
  // 陈旧产物清理（本生成器此前写过、现已不在清单内的 vendored 文件）
  const freshNames = new Set([...fresh.map((s) => path.posix.basename(s)), "liurengMainCore.js"]);
  for (const entry of fs.readdirSync(ZERI_OUT)) {
    if (!entry.endsWith(".js")) continue;
    if (freshNames.has(entry)) continue;
    const text = fs.readFileSync(path.join(ZERI_OUT, entry), "utf8");
    if (text.startsWith(HEADER)) fs.unlinkSync(path.join(ZERI_OUT, entry));
  }
  // 落盘自检：所有 vendored 文件的 './' 相对 import 必须在 platform/zeri 内可达（否则漏登记依赖）
  for (const name of Object.keys(files)) {
    const text = fs.readFileSync(path.join(ZERI_OUT, name), "utf8");
    const re = /from '(\.[^']+)'/g;
    let m = re.exec(text);
    while (m) {
      const target = path.resolve(ZERI_OUT, m[1].split("/").join(path.sep));
      if (!fs.existsSync(target)) throw new Error(`${name}: 相对 import '${m[1]}' 落盘不存在（依赖清单/复用目标漏缺）`);
      m = re.exec(text);
    }
  }
  return { files, tables };
}

// ─────────────────────── 生成：shims ───────────────────────
function writeShims() {
  const shims = {};
  const dir = path.join(ZERI_OUT, "shims");
  fs.mkdirSync(dir, { recursive: true });
  const body = {
    "electionScan.js": `// [zeri shim] 后端「择日扫描」链路的移动端替身（fail-closed）。
//
// 原版路径: services/electionScan.js（POST /electionscan/scan|explain、/qizhengelectionscan、
//   /indiaelectionscan，经 kentang 本地服务直连）。移动端未接线这些后端 → 取用即显式抛错，
// 绝不返回估算/示例值。测试/金标回放经 globalThis.__HOROSA_ZERI_SCAN_FETCH__ 注入确定性桩
// （(name, values, options) => 响应对象），注入存在时逐调用委托——产品代码路径永不设置该钩子。
function delegate(name, values, options) {
  const hook = typeof globalThis !== "undefined" ? globalThis.__HOROSA_ZERI_SCAN_FETCH__ : null;
  if (typeof hook === "function") {
    return Promise.resolve(hook(name, values, options));
  }
  return Promise.reject(new Error("需后端：" + name + " 依赖本地计算服务（electionscan/kentang），移动端暂未接线"));
}
export function fetchElectionScan(values, options) { return delegate("fetchElectionScan", values, options); }
export function fetchElectionConditionTypes(values, options) { return delegate("fetchElectionConditionTypes", values, options); }
export function fetchElectionExplain(values, options) { return delegate("fetchElectionExplain", values, options); }
export function fetchQizhengElectionScan(values, options) { return delegate("fetchQizhengElectionScan", values, options); }
export function fetchQizhengElectionExplain(values, options) { return delegate("fetchQizhengElectionExplain", values, options); }
export function fetchIndiaElectionScan(values, options) { return delegate("fetchIndiaElectionScan", values, options); }
export function fetchIndiaElectionExplain(values, options) { return delegate("fetchIndiaElectionExplain", values, options); }
export default { fetchElectionScan, fetchElectionConditionTypes, fetchElectionExplain, fetchQizhengElectionScan, fetchQizhengElectionExplain, fetchIndiaElectionScan, fetchIndiaElectionExplain };
`,
    "request.js": `// [zeri shim] 原版 utils/request.js（dva fetch + 加解密 + 重试）移动端未接线：取用即显式失败。
export default function request() {
  throw new Error("需后端：utils/request 依赖本地服务通道，移动端暂未接线");
}
`,
    "kentangServiceRoot.js": `// [zeri shim] 原版 integrations/kentang/serviceRoot（本地 kentang 服务端点装配）移动端未接线：取用即显式失败。
export function buildKentangEndpoint() {
  throw new Error("需后端：kentang 服务端点装配未接线");
}
export const KENTANG_SERVICE_CONFIG = {};
export default { buildKentangEndpoint, KENTANG_SERVICE_CONFIG };
`,
    "kentangCache.js": `// [zeri shim] 原版 utils/kentangCache（三层缓存 + 在途去重）移动端未接线：取用即显式失败。
export async function cachedKentangFetch() {
  throw new Error("需后端：kentang 缓存抓取未接线");
}
export async function prefetchKentang() {
  throw new Error("需后端：kentang 预取未接线");
}
export function buildKentangCacheKey() {
  throw new Error("需后端：kentang 缓存键未接线");
}
export default { cachedKentangFetch, prefetchKentang, buildKentangCacheKey };
`,
    "astroAiSnapshot.js": `// [zeri shim] 原版 utils/astroAiSnapshot.js（2,146 行整盘判读快照组装）未随本批移植。
//
// 天星快照 buildTianxingSnapshot 中该段调用在 try/catch 内（无盘不产段），此处 fail-closed
// 抛错 → 与原版「无盘不产段」同形；金标两侧同桩（见 fixture meta.stubbed），该段不参与 parity。
export function buildAstroSnapshotContent() {
  throw new Error("未随包：astroAiSnapshot（选中时刻星盘正文段）未接线，快照不产该段");
}
export function buildAstroSnapshotText() {
  throw new Error("未随包：astroAiSnapshot（选中时刻星盘正文段）未接线，快照不产该段");
}
export default { buildAstroSnapshotContent, buildAstroSnapshotText };
`,
  };
  for (const [name, text] of Object.entries(body)) {
    const bytes = Buffer.from(text.replace(/\r?\n/g, "\r\n"), "utf8");
    fs.writeFileSync(path.join(dir, name), bytes);
    shims[name] = { path: `shims/${name}`, sha256: sha256(bytes), purpose: name === "astroAiSnapshot.js" ? "unported-chain" : "backend-fail-closed" };
  }
  return shims;
}

// ─────────────────────── 提取工具（与测试同式） ───────────────────────
function locateByBrace(text, startLine, label) {
  const lines = text.split(/\r?\n/);
  let depth = 0;
  for (let i = startLine - 1; i < lines.length; i += 1) {
    for (const ch of lines[i]) {
      if (ch === "{") depth += 1;
      else if (ch === "}") depth -= 1;
    }
    if (depth === 0) return { start: startLine, end: i + 1 };
    if (depth < 0) throw new Error(`${label}: 括号失衡`);
  }
  throw new Error(`${label}: 未闭合`);
}
function findLine(text, re, label) {
  const lines = text.split(/\r?\n/);
  for (let i = 0; i < lines.length; i += 1) {
    if (re.test(lines[i])) return i + 1;
  }
  throw new Error(`${label}: 未找到起始行`);
}
function extractFunction(text, name) {
  const start = findLine(text, new RegExp(`^(export )?function ${name}\\s*\\(`), `函数 ${name}`);
  const { end } = locateByBrace(text, start, `函数 ${name}`);
  const chunk = text.split(/\r?\n/).slice(start - 1, end).join("\r\n");
  return { text: chunk.replace(/^export /, ""), start, end, kind: "function", name };
}
function extractConst(text, name) {
  const start = findLine(text, new RegExp(`^(export )?const ${name}\\s*=`), `常量 ${name}`);
  const lines = text.split(/\r?\n/);
  let depth = 0;
  for (let i = start - 1; i < lines.length; i += 1) {
    for (const ch of lines[i]) {
      if (/[{([]/.test(ch)) depth += 1;
      else if (/[})\]]/.test(ch)) depth -= 1;
    }
    if (depth === 0) {
      const chunk = lines.slice(start - 1, i + 1).join("\r\n");
      return { text: chunk.replace(/^export /, ""), start, end: i + 1, kind: "const", name };
    }
  }
  throw new Error(`常量 ${name} 未闭合`);
}

/** liurengMainCore.js：从原版 LiuRengMain.js（React 组件）逐字切片。
 *  mode='vendored' → 落盘 web/src/platform/zeri/（imports 指向仓库复用副本）；
 *  mode='oracle'   → 写 scratch（imports 用 @original/ 前缀由 esbuild 解析回原版文件）。 */
function buildLiurengCore(mode) {
  const spec = EXTRACTED_FILES["liurengMainCore.js"];
  const sourceRel = spec.sources[0];
  const text = readOriginalText(sourceRel);
  const sourceSha = sha256(readOriginal(sourceRel));
  const slices = {};
  const parts = [];
  // 大区段：DA_GE_META .. getChartYue 末（区段内含 matchDaGe/XiaoJuReferences 的全部内部辅助）。
  const blockStart = findLine(text, /^export const DA_GE_META = \{/, "DA_GE_META");
  const getChartYueStart = findLine(text, /^function getChartYue\(chartObj\)\{/, "getChartYue");
  const blockEnd = locateByBrace(text, getChartYueStart, "getChartYue").end;
  const blockText = text.split(/\r?\n/).slice(blockStart - 1, blockEnd).join("\r\n");
  slices["reference-core"] = {
    kind: "block", source: sourceRel, sourceSha256: sourceSha, startLine: blockStart, endLine: blockEnd,
    sha256: sha256(Buffer.from(blockText, "utf8")), startMark: "// [block-start reference-core]", endMark: "// [block-end reference-core]",
  };
  parts.push([slices["reference-core"].startMark, blockText, slices["reference-core"].endMark].join("\r\n"));
  for (const name of ["cleanKey", "extractGanZi", "buildLiuRengLayout", "buildKeData", "buildSanChuanData"]) {
    const slice = extractFunction(text, name);
    slices[name] = {
      kind: "function", source: sourceRel, sourceSha256: sourceSha, startLine: slice.start, endLine: slice.end,
      sha256: sha256(Buffer.from(slice.text, "utf8")),
    };
    parts.push(`export ${slice.text}`);
  }
  const jiazi = extractConst(text, "JiaZiList");
  slices["JiaZiList"] = {
    kind: "const", source: sourceRel, sourceSha256: sourceSha, startLine: jiazi.start, endLine: jiazi.end,
    sha256: sha256(Buffer.from(jiazi.text, "utf8")),
  };
  parts.push(`export ${jiazi.text}`);
  const oracleImports = [
    "import * as AstroConst from '@original/constants/AstroConst';",
    "import * as LRConst from '@original/components/liureng/LRConst';",
    "import { normalizeLiuRengJiangName } from '@original/components/liureng/LRShenJiangDoc';",
    "import { resolveLiuRengTwelvePanStyle } from '@original/components/liureng/LRPanStyle';",
    "import ChuangChart from '@original/components/liureng/ChuangChart';",
  ];
  const imports = mode === "oracle" ? oracleImports : spec.imports;
  const header = eol([
    `${HEADER} generated 产物 · 六壬主链纯函数（原版 components/lrzhan/LiuRengMain.js 逐字切片）`,
    ` * 原版路径: ${sourceRel}`,
    ` * 原版 sha256: ${sourceSha}`,
    ` * 本文件为生成产物（scripts/generate-zeri-oracle.cjs），请勿手改；`,
    ` * 函数体/常量/行区间块一字未改，仅前置 \`export \` 与 block 标记行（标记行由生成器固定写明）；`,
    ` * 逐字复核见 web/tests/zeri-original-source-parity.test.ts。`,
    ` */`,
  ].join("\n"));
  const fileText = header + "\r\n" + BODY_MARK + imports.join("\r\n") + "\r\n\r\n" + parts.join("\r\n\r\n") + "\r\n";
  const outPath = mode === "oracle"
    ? path.join(SCRATCH, "liurengMainCore.original.js")
    : path.join(ZERI_OUT, "liurengMainCore.js");
  fs.writeFileSync(outPath, Buffer.from(fileText, "utf8"));
  return {
    outPath,
    text: fileText,
    name: "liurengMainCore.js",
    kind: "extracted",
    sources: { [sourceRel]: sourceSha },
    sourceSha256: { [sourceRel]: sourceSha },
    vendoredSha256: sha256(Buffer.from(fileText, "utf8")),
    slices,
  };
}

// ─────────────────────── 主流程（生成 vendored + fixture 骨架；金标在 part2 追加） ───────────────────────
async function main() {
  fs.mkdirSync(SCRATCH, { recursive: true });
  // 复用副本证据（原版 sha 与仓库副本 sha 对照）
  const reused = [];
  for (const [canonical, target] of Object.entries(REUSE)) {
    const originalSha = sha256(readOriginal(canonical));
    const repoRel = REUSE_REPO_PATH[canonical];
    const repoBytes = fs.readFileSync(path.join(repoRoot, repoRel.split("/").join(path.sep)));
    reused.push({
      source: canonical,
      target,
      originalSha256: originalSha,
      repoSha256: sha256(repoBytes),
      byteIdentical: sha256(repoBytes) === originalSha,
      evidence: repoRel,
    });
  }
  const { files, tables } = writeVendoredFiles();
  const shims = writeShims();
  const extracted = { "liurengMainCore.js": buildLiurengCore("vendored") };
  delete extracted["liurengMainCore.js"].outPath;
  delete extracted["liurengMainCore.js"].text;

  // 金标（part2）：直接执行未改动原版模块。
  const golden = require("./generate-zeri-oracle-cases.cjs");
  const goldenResult = await golden.buildGolden({
    SRC, ZERI_OUT, SCRATCH, sha256, eol,
    buildLiurengCoreOracle: () => buildLiurengCore("oracle"),
    readOriginalText,
  });
  const { cases, scans, orchestrator, counts, stubSource, typeKeys, ...rest } = goldenResult;

  const payload = {
    schema: 1,
    meta: {
      basis: "Windows astrostudyui/src untouched JS executed via esbuild; backend modules stubbed deterministically (see meta.stubbed), React component LiuRengMain sliced verbatim (see meta.extracted)",
      headerBegin: "/* [vendored-zeri]",
      bodyMark: "// ── vendored-body-begin ──\r\n",
      files: { ...files, ...tables },
      extracted,
      shims,
      reused,
      stubbed: [
        { source: "services/electionScan.js", reason: "后端 /electionscan 未接线 → fail-closed shim；金标两侧同确定性桩" },
        { source: "utils/request.js", reason: "dva/antd/forge 后端通道未接线 → fail-closed shim" },
        { source: "integrations/kentang/serviceRoot.js", reason: "本地 kentang 服务装配未接线 → fail-closed shim" },
        { source: "utils/kentangCache.js", reason: "kentang 缓存抓取未接线 → fail-closed shim" },
        { source: "utils/astroAiSnapshot.js", reason: "整盘判读快照未随本批移植 → fail-closed shim（tianxingSnapshot 内 try/catch 包住；该段不参与 parity）" },
        { source: "components/lrzhan/LiuRengMain.js", reason: "React 组件 → 纯函数区段逐字切片为 liurengMainCore.js（见 meta.extracted）" },
      ],
      caseCounts: counts({ cases, scans, orchestrator }),
      stubSource: { scan: stubSource.scan, scanEntry: "stubScanResponse", seg: stubSource.seg, segEntry: "segFetchStub", usage: "测试侧 new Function('payload', src + '\\nreturn <entry>(payload);')；产品链路不可达（shim 恒 fail-closed）" },
      typeKeys,
    },
    cases,
    scans,
    orchestrator,
    ...rest,
  };
  fs.writeFileSync(FIXTURE, JSON.stringify(payload) + "\n", "utf8");
  const total = cases.length + scans.length + orchestrator.length;
  console.log(`zeri oracle: ${total} cases / files ${Object.keys(payload.meta.files).length} -> ${FIXTURE} (${fs.statSync(FIXTURE).size} bytes)`);
}

main().catch((e) => { console.error(e); process.exit(1); });
