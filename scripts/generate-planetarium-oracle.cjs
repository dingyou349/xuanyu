// 天文馆（planetarium）移植：vendored 文件生成 + 原版金标冻结 + 真实后端契约采样。
//
// 原版链路（星阙 Windows astrostudyui）：
//   前端：components/planetarium/planetariumProjection.js（纯投影 22 导出）、
//         planetariumStarNames.js（HR 专名表）、planetariumStarSearch.js（找星/建索引/按名搜索）、
//         PlanetariumBabylon.js（七图层与天体渲染主体，本脚本从中**逐字提取**图层纯逻辑）、
//         PlanetariumMain.js（加载壳，另见移动端既有 src/planetarium/PlanetariumMain.tsx）。
//   后端：astropy/websrv/webplanetariumsrv.py（/planetarium/state；swisseph 真实星历）。
//         Python 驱动仅在执行期以 cherrypy stub 顶替框架（请求/框架层不在本批金标内），
//         astronomical 计算函数（_build_overlays/_build_rise_set/_build_trails/PerChart 等）为**未改动原版**。
//
// 本脚本：
//   ① 整文件随包（正文逐字 + 仅 import 路径归一化）：
//        web/src/platform/planetarium/{planetariumProjection,planetariumStarNames,planetariumStarSearch}.js
//   ② 从**未改动原版** PlanetariumBabylon.js 逐字提取七图层逻辑（常量 + 纯函数 + 图层构形方法）
//         → web/src/platform/planetarium/planetariumLayers.js（正文为原版字节切片，仅记录可逆归一化）
//   ③ 金标冻结（≥300 例）：
//        - 投影 22 函数：esbuild 直接执行未改动原版 planetariumProjection.js
//        - 图层纯函数：vm 内执行原版 PlanetariumBabylon.js 的逐字切片（BABYLON 仅 Color3/Vector3 stub）
//        - 七图层几何：以记录型宿主执行原版 createOverlayLines/createHouseLabels/createZodiacSectors/
//          createSu28Sectors/createTraditionalLayer（记录原版真实产出的线几何/标签/半径/颜色/可见性）
//   ④ 真实后端契约采样：用 python 直执行未改动原版 webplanetariumsrv.py 的天文函数 +
//        flatlib PerChart（swisseph 真值），冻结固定请求下的 bodies/overlays/traditions/sky 样本，
//        作为运行期 mock 端点固定真值（测试不做本地近似）。
//
// 运行：node scripts/generate-planetarium-oracle.cjs
const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");
const vm = require("node:vm");
const { execFileSync } = require("node:child_process");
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
const PLANETARIUM_SRC = path.join(SRC, "components", "planetarium");
const OUT = path.join(repoRoot, "web", "src", "platform", "planetarium");
const FIXTURE = path.join(repoRoot, "web", "tests", "fixtures", "planetarium-original-source-oracle.json");
const SCRATCH = path.join(repoRoot, "web", "scratch", "planetarium-oracle"); // web/scratch 已被 .gitignore 覆盖

const sha256 = (buf) => crypto.createHash("sha256").update(buf).digest("hex");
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
    const n = occurrences(out, op.from);
    if (n !== op.count) {
      throw new Error(`${label} op#${i} 期望 ${op.count} 处 ${JSON.stringify(op.from)}，实得 ${n}`);
    }
    out = out.split(op.from).join(op.to);
  });
  return out;
}
const jsonify = (v) => (v === undefined ? null : JSON.parse(JSON.stringify(v)));

// ────────────────────── ① 整文件随包 ──────────────────────
const HEADER_BEGIN = "/* [vendored-planetarium]";
const BODY_MARK = "// ── vendored-body-begin ──\r\n";

function headerFor({ name, source, originalSha, ops }) {
  const lines = [
    `${HEADER_BEGIN} 星阙原版逐字移植（Windows Horosa-Web）`,
    ` * 原版路径: ${source}`,
    ` * 原版 sha256: ${originalSha}`,
    ops.length
      ? ` * 归一化 ${ops.length} 处声明变更（import 路径），逐条见`
      : ` * 归一化 0 处声明变更（正文与原版逐字节一致），记录见`,
    ` *   web/tests/fixtures/planetarium-original-source-oracle.json（meta.files[${JSON.stringify(name)}].normalizations）`,
    ` * 正文与原版逐字一致；还原校验: web/tests/planetarium-original-source-parity.test.ts`,
    ` */`,
  ];
  return lines.join("\r\n") + "\r\n" + BODY_MARK;
}

function vendorWhole(relPath, outName, ops) {
  const raw = fs.readFileSync(path.join(SRC, relPath.split("/").join(path.sep)));
  const originalSha256 = sha256(raw);
  const text = raw.toString("utf8").replace(/\r?\n/g, "\r\n");
  const body = ops.length ? applyNormalized(text, ops) : text;
  const vendored = headerFor({ name: outName, source: relPath, originalSha: originalSha256, ops }) + body;
  fs.writeFileSync(path.join(OUT, outName), Buffer.from(vendored, "utf8"));
  return {
    kind: "js",
    source: relPath,
    originalSha256,
    vendoredSha256: sha256(Buffer.from(vendored, "utf8")),
    normalizations: ops,
  };
}
function applyNormalized(text, ops) {
  let out = text;
  ops.forEach((op) => {
    const n = occurrences(out, op.from);
    if (n !== op.count) throw new Error(`vendor op 期望 ${op.count} 处 ${JSON.stringify(op.from)}，实得 ${n}`);
    out = out.split(op.from).join(op.to);
  });
  return out;
}

// ────────────────────── ② 从 PlanetariumBabylon.js 逐字提取图层逻辑 ──────────────────────
const BABYLON_FILE = "components/planetarium/PlanetariumBabylon.js";

function readOriginalLines(relPath) {
  const raw = fs.readFileSync(path.join(SRC, relPath.split("/").join(path.sep)));
  const text = raw.toString("utf8").replace(/\r?\n/g, "\r\n");
  return { raw, text, lines: text.split("\r\n"), originalSha256: sha256(raw) };
}

function extractBlocks(file, blockSpecs) {
  const { lines } = file;
  const blocks = [];
  for (const spec of blockSpecs) {
    const starts = [];
    lines.forEach((line, i) => { if (line === spec.start) starts.push(i); });
    if (starts.length !== 1) {
      throw new Error(`提取块 ${spec.name}: 起始行应唯一，实得 ${starts.length} 处（${JSON.stringify(spec.start)}）`);
    }
    const startIdx = starts[0];
    let endIdx = -1;
    if (spec.end !== undefined) {
      for (let i = startIdx + 1; i < lines.length; i += 1) {
        if (lines[i] === spec.end) { endIdx = i; break; }
      }
      if (endIdx < 0) throw new Error(`提取块 ${spec.name}: 未找到结束行 ${JSON.stringify(spec.end)}`);
    } else if (!spec.start.startsWith("\t")) {
      // 单行常量块：起始行即全文。
      endIdx = startIdx;
    } else {
      // 类方法：扫到第一个「tab + }」行（方法体结束）；随后以编译校验防漂移。
      for (let i = startIdx + 1; i < lines.length; i += 1) {
        if (lines[i] === "\t}") { endIdx = i; break; }
      }
      if (endIdx < 0) throw new Error(`提取块 ${spec.name}: 未找到方法结束行`);
    }
    const text = lines.slice(startIdx, endIdx + 1).join("\r\n");
    if (!text.includes(spec.start)) throw new Error(`提取块 ${spec.name}: 正文漂移`);
    blocks.push({ name: spec.name, startLine: startIdx + 1, endLine: endIdx + 1, text, sha256: sha256(Buffer.from(text, "utf8")) });
  }
  return blocks;
}

// 提取清单：七图层所需的常量/纯函数/图层构形方法（全部为原版逐字切片）。
const LAYER_BLOCK_SPECS = [
  { name: "SKY_RADIUS", start: "const SKY_RADIUS = 2600;" },
  { name: "BODY_RADIUS", start: "const BODY_RADIUS = 820;" },
  { name: "STAR_RADIUS", start: "const STAR_RADIUS = 780;" },
  { name: "LINE_RADIUS", start: "const LINE_RADIUS = 760;" },
  { name: "OBSERVER_EYE_HEIGHT", start: "const OBSERVER_EYE_HEIGHT = 5;" },
  { name: "GROUND_MIN_FOV", start: "const GROUND_MIN_FOV = 0.18;" },
  { name: "GROUND_MAX_FOV", start: "const GROUND_MAX_FOV = 1.62;" },
  { name: "ORBIT_MIN_RADIUS", start: "const ORBIT_MIN_RADIUS = 80;" },
  { name: "ORBIT_MAX_RADIUS", start: "const ORBIT_MAX_RADIUS = 2400;" },
  { name: "PLANETARIUM_PERF_KEY", start: "const PLANETARIUM_PERF_KEY = '__horosaPlanetariumPerf';" },
  { name: "STAR_MAG_LIMIT_MIN", start: "const STAR_MAG_LIMIT_MIN = 1.0;" },
  { name: "STAR_MAG_LIMIT_MAX", start: "const STAR_MAG_LIMIT_MAX = 6.5;" },
  { name: "BODY_LABELS", start: "const BODY_LABELS = {", end: "};" },
  { name: "BODY_ENGLISH_LABELS", start: "const BODY_ENGLISH_LABELS = {", end: "};" },
  { name: "DEFAULT_LAYERS", start: "const DEFAULT_LAYERS = {", end: "};" },
  { name: "LAYER_GROUPS", start: "const LAYER_GROUPS = [", end: "];" },
  { name: "PROFESSIONAL_LAYERS", start: "const PROFESSIONAL_LAYERS = { equatorialGrid: true, eclipticGrid: true, coordLabels: true, raHourScale: true, eclipticDegreeScale: true, celestialPoles: true, eclipticPoles: true, galacticEquator: true, starNames: true };" },
  { name: "SU28_PALACE_COLORS", start: "const SU28_PALACE_COLORS = [", end: "];" },
  { name: "SU28_SEQUENCE", start: "const SU28_SEQUENCE = ['角', '亢', '氐', '房', '心', '尾', '箕', '斗', '牛', '女', '虚', '危', '室', '壁', '奎', '娄', '胃', '昴', '毕', '觜', '参', '井', '鬼', '柳', '星', '张', '翼', '轸'];" },
  { name: "su28SequenceIndex", start: "function su28SequenceIndex(item){", end: "}" },
  { name: "ASTERISM_GROUP_COLORS", start: "const ASTERISM_GROUP_COLORS = {", end: "};" },
  { name: "ASTERISM_SYMBOL_COLORS", start: "const ASTERISM_SYMBOL_COLORS = {", end: "};" },
  { name: "ASTERISM_DEFAULT_COLOR", start: "const ASTERISM_DEFAULT_COLOR = new BABYLON.Color3(0.72, 0.78, 0.86);" },
  { name: "asterismColor", start: "function asterismColor(item){", end: "}" },
  { name: "degToRad", start: "function degToRad(deg){", end: "}" },
  { name: "normalizeAzimuth", start: "function normalizeAzimuth(azimuth){", end: "}" },
  { name: "clamp", start: "function clamp(value, min, max){", end: "}" },
  { name: "toSkyVector", start: "function toSkyVector(item, radius){", end: "}" },
  { name: "normalizeDegrees", start: "function normalizeDegrees(deg){", end: "}" },
  { name: "radToDeg", start: "function radToDeg(rad){", end: "}" },
  { name: "parseGeoDegree", start: "function parseGeoDegree(value){", end: "}" },
  { name: "observerFromData", start: "function observerFromData(observer){", end: "}" },
  { name: "angularDistance", start: "function angularDistance(start, end){", end: "}" },
  { name: "circularMidpoint", start: "function circularMidpoint(start, end){", end: "}" },
  { name: "su28DisplayName", start: "function su28DisplayName(item){", end: "}" },
  { name: "houseDisplayName", start: "function houseDisplayName(item, idx){", end: "}" },
  { name: "preferredVisiblePoint", start: "function preferredVisiblePoint(points){", end: "}" },
  { name: "allAboveHorizon", start: "function allAboveHorizon(items){", end: "}" },
  { name: "shouldShowModeBoundItem", start: "function shouldShowModeBoundItem(item, viewMode, showBelowHorizon){", end: "}" },
  { name: "ZODIAC_LABELS_CN", start: "const ZODIAC_LABELS_CN = ['白羊','金牛','双子','巨蟹','狮子','处女','天秤','天蝎','射手','摩羯','水瓶','双鱼'];" },
  { name: "ZODIAC_LABELS_EN", start: "const ZODIAC_LABELS_EN = ['Aries','Taurus','Gemini','Cancer','Leo','Virgo','Libra','Scorpio','Sagittarius','Capricorn','Aquarius','Pisces'];" },
  { name: "zodiacInfoForLon", start: "function zodiacInfoForLon(lon){", end: "}" },
  { name: "houseForLon", start: "function houseForLon(lon, houses){", end: "}" },
  { name: "starLimitForMag", start: "function starLimitForMag(magLimit){", end: "}" },
  { name: "buildRequestParams", start: "function buildRequestParams(fields, time, extras){", end: "}" },
  // —— 图层构形方法（类方法，逐字切片） ——
  { name: "createLine", start: "\tcreateLine(name, points, color, alpha, parent, radius, projectable = false){" },
  { name: "createShortRadialLine", start: "\tcreateShortRadialLine(name, item, color, alpha, parent, outerRadius, innerRadius, projectable = false){" },
  { name: "createOverlayLines", start: "\tcreateOverlayLines(overlays, observer){" },
  { name: "createHouseLabels", start: "\tcreateHouseLabels(houses, observer, parent){" },
  { name: "createZodiacSectors", start: "\tcreateZodiacSectors(zodiacItems, observer){" },
  { name: "createSu28Sectors", start: "\tcreateSu28Sectors(items, observer){" },
  { name: "createTraditionalLayer", start: "\tcreateTraditionalLayer(kind, items, color, diameter){" },
  { name: "magVisible", start: "\tmagVisible(mag){" },
  { name: "layerAllowsMesh", start: "\tlayerAllowsMesh(mesh){" },
];

const LAYER_MODULE_BLOCKS = [
  "SKY_RADIUS", "BODY_RADIUS", "STAR_RADIUS", "LINE_RADIUS", "OBSERVER_EYE_HEIGHT",
  "GROUND_MIN_FOV", "GROUND_MAX_FOV", "ORBIT_MIN_RADIUS", "ORBIT_MAX_RADIUS", "PLANETARIUM_PERF_KEY",
  "STAR_MAG_LIMIT_MIN", "STAR_MAG_LIMIT_MAX", "BODY_LABELS", "BODY_ENGLISH_LABELS",
  "DEFAULT_LAYERS", "LAYER_GROUPS", "PROFESSIONAL_LAYERS", "SU28_PALACE_COLORS", "SU28_SEQUENCE",
  "su28SequenceIndex", "ASTERISM_GROUP_COLORS", "ASTERISM_SYMBOL_COLORS", "ASTERISM_DEFAULT_COLOR",
  "asterismColor", "degToRad", "normalizeAzimuth", "clamp", "toSkyVector", "normalizeDegrees", "radToDeg",
  "parseGeoDegree", "observerFromData", "angularDistance", "circularMidpoint", "su28DisplayName",
  "houseDisplayName", "preferredVisiblePoint", "allAboveHorizon", "shouldShowModeBoundItem",
  "ZODIAC_LABELS_CN", "ZODIAC_LABELS_EN", "zodiacInfoForLon", "houseForLon", "starLimitForMag",
  "buildRequestParams",
  // 图层构形方法（原版类方法切片；以 host 为第一参数、this.→host.、BABYLON.→host.BABYLON.）
  "createLine", "createShortRadialLine", "createOverlayLines", "createHouseLabels",
  "createZodiacSectors", "createSu28Sectors", "createTraditionalLayer", "magVisible", "layerAllowsMesh",
];
const LAYER_EXPORTS = LAYER_MODULE_BLOCKS.filter((n) => !["PLANETARIUM_PERF_KEY"].includes(n));

// 类方法签名归一化：原版类方法 → 独立函数（第一参数 host 承接原 this；this./BABYLON. 相应改写）。
const METHOD_SIGNATURE_OPS = [
  { from: "\tcreateLine(name, points, color, alpha, parent, radius, projectable = false){", to: "function createLine(host, name, points, color, alpha, parent, radius, projectable = false){" },
  { from: "\tcreateShortRadialLine(name, item, color, alpha, parent, outerRadius, innerRadius, projectable = false){", to: "function createShortRadialLine(host, name, item, color, alpha, parent, outerRadius, innerRadius, projectable = false){" },
  { from: "\tcreateOverlayLines(overlays, observer){", to: "function createOverlayLines(host, overlays, observer){" },
  { from: "\tcreateHouseLabels(houses, observer, parent){", to: "function createHouseLabels(host, houses, observer, parent){" },
  { from: "\tcreateZodiacSectors(zodiacItems, observer){", to: "function createZodiacSectors(host, zodiacItems, observer){" },
  { from: "\tcreateSu28Sectors(items, observer){", to: "function createSu28Sectors(host, items, observer){" },
  { from: "\tcreateTraditionalLayer(kind, items, color, diameter){", to: "function createTraditionalLayer(host, kind, items, color, diameter){" },
  { from: "\tmagVisible(mag){", to: "function magVisible(host, mag){" },
  { from: "\tlayerAllowsMesh(mesh){", to: "function layerAllowsMesh(host, mesh){" },
];

// 归一化（全部可逐条逆向回放，记录在 fixture）：
//   ① 类方法签名 → 独立函数（host 参数承接原 this）
//   ② BABYLON.Color3(…) → [r, g, b]；toSkyVector 的 BABYLON.Vector3(…) → 普通 {x,y,z}
//   ③ this. → host.；④ 余下 BABYLON. → host.BABYLON.
function layerNormalizations(bodyText) {
  const ops = [];
  for (const op of METHOD_SIGNATURE_OPS) {
    if (!bodyText.includes(op.from)) throw new Error(`方法签名归一化目标缺失: ${JSON.stringify(op.from)}`);
    ops.push({ op: "sub", from: op.from, to: op.to, count: 1 });
  }
  let staged = applyOps(bodyText, ops, "layerNormalizations/signatures");
  const colorRe = /new BABYLON\.Color3\([^)]*\)/g;
  const seen = new Map();
  const colorOps = [];
  let m = colorRe.exec(staged);
  while (m) {
    const to = "[" + m[0].slice("new BABYLON.Color3(".length, -1) + "]";
    if (seen.has(m[0])) { seen.get(m[0]).count += 1; } else {
      const op = { op: "sub", from: m[0], to, count: 1 };
      seen.set(m[0], op);
      colorOps.push(op);
    }
    m = colorRe.exec(staged);
  }
  const vectorFrom = "return new BABYLON.Vector3(\r\n\t\tr * Math.sin(azRad),\r\n\t\tradius * Math.sin(altRad),\r\n\t\tr * Math.cos(azRad),\r\n\t);";
  const vectorTo = "return { x: r * Math.sin(azRad), y: radius * Math.sin(altRad), z: r * Math.cos(azRad) };";
  if (!staged.includes(vectorFrom)) throw new Error("toSkyVector 的 Vector3 归一化目标缺失");
  colorOps.push({ op: "sub", from: vectorFrom, to: vectorTo, count: 1 });
  ops.push(...colorOps);
  staged = applyOps(staged, colorOps, "layerNormalizations/colors");
  const thisCount = occurrences(staged, "this.");
  if (thisCount <= 0) throw new Error("图层方法未出现 this.，this→host 归一化无法登记");
  ops.push({ op: "sub", from: "this.", to: "host.", count: thisCount });
  staged = staged.split("this.").join("host.");
  const babylonCount = occurrences(staged, "BABYLON.");
  if (babylonCount <= 0) throw new Error("图层方法未出现 BABYLON.，BABYLON→host.BABYLON 归一化无法登记");
  ops.push({ op: "sub", from: "BABYLON.", to: "host.BABYLON.", count: babylonCount });
  return ops;
}

function buildLayerFile(file, blocks, headerOriginalSha) {
  const byName = new Map(blocks.map((b) => [b.name, b]));
  const moduleBlocks = LAYER_MODULE_BLOCKS.map((name) => {
    const block = byName.get(name);
    if (!block) throw new Error(`图层模块缺少提取块 ${name}`);
    return block;
  });
  const bodyRaw = moduleBlocks.map((b) => b.text).join("\r\n");
  // 各提取块在提取段中的字节偏移（测试据块 sha256 校验「逐块拼接 = 提取段」）。
  let blockOffset = 0;
  const blockOffsets = moduleBlocks.map((b) => {
    const entry = { name: b.name, startLine: b.startLine, endLine: b.endLine, offset: blockOffset, length: Buffer.byteLength(b.text, "utf8"), sha256: b.sha256 };
    blockOffset += Buffer.byteLength(b.text, "utf8") + 2; // + "\r\n" 连接符
    return entry;
  });
  const ops = layerNormalizations(bodyRaw);
  const body = applyOps(bodyRaw, ops, "planetariumLayers.js");
  // 生成尾部（非原版字节；金标/还原校验会先剥除它再核对提取段）。
  // 依赖与原版 PlanetariumBabylon.js 一致：投影函数来自同目录逐字随包的 planetariumProjection.js。
  const trailer = "\r\nimport { eclipticToEquatorial, projectedEquatorialItem } from \"./planetariumProjection.js\";\r\n"
    + "const PLANETARIUM_LAYER_BLOCKS = " + JSON.stringify(LAYER_EXPORTS) + ";\r\n"
    + "export {\r\n" + LAYER_EXPORTS.map((n) => `\t${n},`).join("\r\n") + "\r\n\tPLANETARIUM_LAYER_BLOCKS,\r\n};\r\n";
  // 提取段 sha256 = 原版行区间逐字节连接（未归一化）的哈希；正文逆向回放后必须还原到它。
  const extractSha256 = sha256(Buffer.from(bodyRaw, "utf8"));
  const headerLines = [
    `${HEADER_BEGIN} 星阙原版逐字提取移植（Windows Horosa-Web）`,
    ` * 原版路径: ${BABYLON_FILE}（七图层与天体渲染主体，5889 行）`,
    ` * 原版 sha256: ${headerOriginalSha}`,
    ` * 提取段 sha256: ${extractSha256}（本文件正文 = 下方列出的原版行区间逐字节连接）`,
    ` * 提取块（原版行号，正文逐字节一致，逐块 sha256 见 fixture meta.files["planetariumLayers.js"].blocks）:`,
    ...moduleBlocks.map((b) => ` *   - ${b.name}: 行 ${b.startLine}-${b.endLine}`),
    ` * 归一化 ${ops.length} 处（BABYLON.Color3/Vector3 → 纯数组/对象，可逐条逆向回放），见 fixture normalizations。`,
    ` * 正文与原版逐字一致；还原校验: web/tests/planetarium-original-source-parity.test.ts`,
    ` */`,
  ];
  const vendored = headerLines.join("\r\n") + "\r\n" + BODY_MARK + body + trailer;
  fs.writeFileSync(path.join(OUT, "planetariumLayers.js"), Buffer.from(vendored, "utf8"));
  if (process.env.PLANETARIUM_ORACLE_DUMP) {
    fs.mkdirSync(SCRATCH, { recursive: true });
    fs.writeFileSync(path.join(SCRATCH, "planetariumLayers.bodyRaw.txt"), Buffer.from(bodyRaw, "utf8"));
  }
  return {
    kind: "extracted-js",
    source: BABYLON_FILE,
    originalSha256: headerOriginalSha,
    extractSha256,
    vendoredSha256: sha256(Buffer.from(vendored, "utf8")),
    trailer,
    blocks: blockOffsets,
    extractByteLength: Buffer.byteLength(bodyRaw, "utf8"),
    normalizations: ops,
  };
}

// ────────────────────── ③ 金标冻结 ──────────────────────
function stubColor3(r, g, b) { return { r, g, b }; }
function makeBabylonStub() {
  class Color3 { constructor(r, g, b) { this.r = r; this.g = g; this.b = b; } }
  class Vector3 { constructor(x, y, z) { this.x = x; this.y = y; this.z = z; } }
  return { Color3, Vector3 };
}

async function loadOriginalProjection() {
  const bundle = await esbuild.build({
    stdin: {
      contents: `export * from ${JSON.stringify(path.join(PLANETARIUM_SRC, "planetariumProjection.js"))};`,
      resolveDir: PLANETARIUM_SRC,
      sourcefile: "original-planetarium-oracle-entry.js",
      loader: "js",
    },
    bundle: true, write: false, platform: "node", format: "cjs", target: "node20",
    logLevel: "silent",
  });
  const module = { exports: {} };
  // eslint-disable-next-line no-new-func
  new Function("module", "exports", "require", bundle.outputFiles[0].text)(module, module.exports, require);
  return module.exports;
}

// 由未改动原版逐字切片组装可执行沙箱模块（BABYLON 仅色/向量 stub；投影函数注入原版真实实现）。
// 模块级声明（const/function）直连；类方法（tab 缩进）包进对象字面量后挂出（body 仍为原版字节）。
function evalOriginalSlice(blocks, names, inject) {
  const byName = new Map(blocks.map((b) => [b.name, b]));
  for (const n of names) {
    if (!byName.get(n)) throw new Error(`切片 ${n} 缺失`);
  }
  const sandbox = Object.assign({ BABYLON: makeBabylonStub(), Math, Number, String, JSON, isFinite, console }, inject || {});
  const context = vm.createContext(sandbox);
  const declNames = names.filter((n) => !/^\t/.test(byName.get(n).text));
  const methodNames = names.filter((n) => /^\t/.test(byName.get(n).text));
  const source = [
    ...declNames.map((n) => byName.get(n).text),
    ...(methodNames.length ? ["const __sliceMethods = {", methodNames.map((n) => byName.get(n).text).join(",\r\n"), "};"] : []),
    "this.__exports = {};",
    ...declNames.map((n) => `this.__exports.${n} = ${n};`),
    ...methodNames.map((n) => `this.__exports.${n} = __sliceMethods.${n};`),
  ].join("\r\n");
  vm.runInContext(source, context, { filename: "unchanged-original-PlanetariumBabylon-slice.js" });
  return { sandbox, exports: sandbox.__exports };
}

// 图层构形方法：以「记录型宿主」（与 parity 测试共用的 platform/planetarium/layerHost.js）执行
// 未改动原版方法，记录其真实产出的几何。
function makeGeometrySandbox(host, blocks, S, projection) {
  const methodNames = ["createLine", "createShortRadialLine", "createOverlayLines", "createHouseLabels", "createZodiacSectors", "createSu28Sectors", "createTraditionalLayer"];
  const byName = new Map(blocks.map((b) => [b.name, b]));
  const methodSource = "const __methods = {\r\n" + methodNames.map((n) => byName.get(n).text).join(",\r\n") + "\r\n};\r\n__methods";
  const sandbox = {
    BABYLON: host.BABYLON, Math, Number, String, JSON, isFinite, console,
    toSkyVector: S.toSkyVector, normalizeAzimuth: S.normalizeAzimuth, clamp: S.clamp,
    normalizeDegrees: S.normalizeDegrees, degToRad: S.degToRad, radToDeg: S.radToDeg,
    angularDistance: S.angularDistance, circularMidpoint: S.circularMidpoint,
    su28DisplayName: S.su28DisplayName, houseDisplayName: S.houseDisplayName,
    preferredVisiblePoint: S.preferredVisiblePoint, allAboveHorizon: S.allAboveHorizon,
    SU28_PALACE_COLORS: S.SU28_PALACE_COLORS, BODY_RADIUS: S.BODY_RADIUS, LINE_RADIUS: S.LINE_RADIUS,
    eclipticToEquatorial: projection.eclipticToEquatorial,
    projectedEquatorialItem: projection.projectedEquatorialItem,
    observerFromData: S.observerFromData,
  };
  const context = vm.createContext(sandbox);
  return vm.runInContext(methodSource, context, { filename: "unchanged-original-PlanetariumBabylon-methods.js" });
}

async function loadPackageModule(name) {
  const bundle = await esbuild.build({
    stdin: {
      contents: `export * from ${JSON.stringify(path.join(OUT, name))};`,
      resolveDir: OUT,
      sourcefile: "planetarium-package-entry.js",
      loader: "js",
    },
    bundle: true, write: false, platform: "node", format: "cjs", target: "node20",
    logLevel: "silent",
  });
  const module = { exports: {} };
  // eslint-disable-next-line no-new-func
  new Function("module", "exports", "require", bundle.outputFiles[0].text)(module, module.exports, require);
  return module.exports;
}

// ────────────────────── ④ python 直执行未改动原版后端（真实星历样本） ──────────────────────
function pythonBackendSample() {
  fs.mkdirSync(SCRATCH, { recursive: true });
  const driver = path.join(SCRATCH, "planetarium_backend_probe.py");
  fs.writeFileSync(driver, PY_DRIVER.split("__ROOT__").join(wsRoot), "utf8");
  // 中文样本以 UTF-8 文件回传（Windows 控制台代码页会破坏 stdout 的中文）。
  const sampleFile = path.join(SCRATCH, "planetarium_backend_sample.json");
  if (fs.existsSync(sampleFile)) fs.unlinkSync(sampleFile);
  const out = execFileSync("python", ["-I", driver], {
    encoding: "utf8", maxBuffer: 64 * 1024 * 1024,
    env: Object.assign({}, process.env, { PYTHONIOENCODING: "utf-8" }),
  });
  if (!fs.existsSync(sampleFile)) throw new Error(`python 后端样本文件缺失: ${out.slice(0, 400)}`);
  return JSON.parse(fs.readFileSync(sampleFile, "utf8"));
}

const PY_DRIVER = String.raw`
# -*- coding: utf-8 -*-
# 直执行**未改动原版** astropy/websrv/webplanetariumsrv.py 的天文函数（框架 cherrypy 以 stub 顶替,
# 仅用于在 node 生成脚本里取真实 swisseph 样本,不属金标逻辑改造）。
import sys, types, json, math
ROOT = r"__ROOT__"
sys.path.insert(0, ROOT + r"\astropy")
sys.path.insert(0, ROOT + r"\flatlib-ctrad2")
sys.path.insert(0, ROOT + r"\astropy\websrv")

class _Callable(object):
    def __call__(self, *a, **k):
        return lambda f: f
stub = types.ModuleType("cherrypy")
stub.expose = lambda f: f
stub.config = lambda **kw: (lambda f: f)
stub.tools = types.SimpleNamespace(json_in=_Callable(), cors=_Callable())
stub.request = types.SimpleNamespace(json={}, method="POST")
sys.modules["cherrypy"] = stub

import webplanetariumsrv as W
from astrostudy.perchart import PerChart

DATA = {"date": "2026/10/17", "time": "12:00:00", "ad": 1, "zone": "+08:00",
        "lat": 39.9, "lon": 116.4, "gpsLat": 39.9, "gpsLon": 116.4,
        "name": "观测地", "pos": "北京", "hsys": 1, "zodiacal": 0, "siderealAyanamsa": "",
        "doubingSu28": 0, "southchart": 0, "predictive": False, "needpars": False}
W._force_pure_astronomy(DATA)
pc = PerChart(DATA)

bodies = [W._plain_obj(item) for item in W._chart_objects(pc)]
sun_body = next((item for item in bodies if item.get("id") == W.const.SUN), None)
sun_altitude = sun_body.get("altitudeAppa") if sun_body else None
for item in bodies:
    item.update(W._visibility_info(item, sun_altitude))

su28 = [W._plain_obj(item) for item in W._safe_perchart_list(pc, "getFixedStarSu28")]
W._fix_moira_su28_equatorial(su28, getattr(pc, "su28Mode", 0), pc.dateTime.jd)
base_catalog = W._base_star_catalog()
W._attach_true_distance_stars(su28, pc, base_catalog)
beidou = [W._plain_obj(item) for item in W._safe_perchart_list(pc, "getBeiDou")]
for group in (su28, beidou):
    for item in group:
        item.update(W._visibility_info(item, sun_altitude))

overlays = W._build_overlays(pc)
moon_phase = W._moon_phase_info(bodies)
rise_set = W._build_rise_set(pc, {"includeRiseSet": True})
trails = W._build_trails(pc, {"includeTrails": True, "trailDays": 5, "trailStep": 1})

payload = {
    "requestParams": DATA,
    "observer": {"jd": pc.dateTime.jd, "lat": 39.9, "lon": 116.4},
    "bodies": bodies,
    "overlays": overlays,
    "traditions": {"su28": su28, "beidou": beidou},
    "sky": {"moonPhase": moon_phase, "sunAltitude": sun_altitude},
    "events": {"riseSet": rise_set},
    "trails": trails,
    "meta": {"stateSchema": "horosa.planetarium.state v1", "su28Mode": getattr(pc, "su28Mode", 0)},
}
import os
with open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "planetarium_backend_sample.json"), "w", encoding="utf-8") as handle:
    json.dump(payload, handle, ensure_ascii=False, default=str)
print("__PLANETARIUM_JSON_BEGIN__")
print(json.dumps({"written": True}))
print("__PLANETARIUM_JSON_END__")
`;

// ────────────────────── 主流程 ──────────────────────
(async function main() {
  fs.mkdirSync(OUT, { recursive: true });

  // ① 整文件随包
  const files = {};
  files["planetariumProjection.js"] = vendorWhole("components/planetarium/planetariumProjection.js", "planetariumProjection.js", []);
  files["planetariumStarNames.js"] = vendorWhole("components/planetarium/planetariumStarNames.js", "planetariumStarNames.js", []);
  files["planetariumStarSearch.js"] = vendorWhole("components/planetarium/planetariumStarSearch.js", "planetariumStarSearch.js", [
    { op: "sub", from: "'./planetariumStarNames'", to: "'./planetariumStarNames.js'", count: 1 },
  ]);

  // ② 图层逻辑逐字提取
  const babylonFile = readOriginalLines(BABYLON_FILE);
  const blocks = extractBlocks(babylonFile, LAYER_BLOCK_SPECS);
  files["planetariumLayers.js"] = buildLayerFile(babylonFile, blocks, babylonFile.originalSha256);

  // ③ 金标冻结
  const projection = await loadOriginalProjection();
  const cases = [];
  const add = (module, fn, args, invoke) => {
    let expected;
    try { expected = jsonify(invoke()); } catch (error) {
      expected = { __error: String((error && error.message) || error) };
    }
    cases.push({ module, fn, args: jsonify(args), expected });
  };

  // ③-1 投影：固定真实样本 + 随机铺开
  let seed = 20261018 >>> 0;
  const rnd = () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296; };
  const range = (a, b) => a + (b - a) * rnd();
  const jdSamples = [2451545, 2451545.5, 2461330.5, 2433282.5, 2378496.5, 2305447.5, 2086307.5, 2816787.5];
  for (let i = 0; i < 120; i += 1) {
    const jd = i < jdSamples.length ? jdSamples[i] : range(2100000, 2700000);
    const ra = range(0, 360), dec = range(-85, 85), lat = range(-80, 80), lon = range(-179, 179);
    const obs = { lat, lon, height: range(0, 3000) };
    const P = projection;
    const table = [
      ["degToRad", [ra]], ["radToDeg", [ra]], ["clamp", [ra, -10, 120]], ["normalizeDegrees", [ra - 720]],
      ["gmstDegrees", [jd]], ["meanObliquityDeg", [jd]], ["nutationLongitudeDeg", [jd]],
      ["apparentSiderealDegrees", [jd]], ["atmosphericRefractionDeg", [dec]],
      ["eclipticToEquatorial", [ra, dec, jd]], ["galacticToEquatorial", [ra, dec]],
      ["precessionAnglesJ2000ToDate", [jd]], ["precessionMatrixJ2000ToDate", [jd]],
      ["applyPrecessionMatrixInto", [P.precessionMatrixJ2000ToDate(jd), ra, dec, {}]],
      ["precessJ2000ToDate", [ra, dec, jd]],
      ["isJ2000Item", [{ kind: i % 2 === 0 ? "catalogStar" : "planet", epoch: i % 4 === 0 ? "J2000" : "date" }]],
      ["equatorialToHorizontal", [ra, dec, jd, obs, i % 2 === 0]],
      ["localSiderealDeg", [jd, lon]], ["hourAngleDeg", [jd, lon, ra]], ["riseTransitSet", [ra, dec, jd, obs]],
      ["sunEclipticLongitude", [jd]],
      ["projectedEquatorialItem", [{ id: `star${i}`, kind: i % 3 === 0 ? "catalogStar" : "planet", epoch: i % 4 === 0 ? "J2000" : "date", ra, decl: dec, lon: ra, lat: dec, visible: false }, jd, obs, i % 2 === 0]],
    ];
    for (const [fn, args] of table) add("projection", fn, args, () => projection[fn](...args));
  }

  // ③-2 图层纯函数（原版逐字切片执行）
  const slice = evalOriginalSlice(blocks, [
    "SKY_RADIUS", "BODY_RADIUS", "STAR_RADIUS", "LINE_RADIUS", "STAR_MAG_LIMIT_MIN", "STAR_MAG_LIMIT_MAX",
    "DEFAULT_LAYERS", "LAYER_GROUPS", "PROFESSIONAL_LAYERS", "SU28_PALACE_COLORS", "SU28_SEQUENCE",
    "su28SequenceIndex", "degToRad", "normalizeAzimuth", "clamp", "toSkyVector", "normalizeDegrees", "radToDeg",
    "parseGeoDegree", "observerFromData", "angularDistance", "circularMidpoint", "su28DisplayName",
    "houseDisplayName", "preferredVisiblePoint", "allAboveHorizon", "shouldShowModeBoundItem",
    "ZODIAC_LABELS_CN", "ZODIAC_LABELS_EN", "zodiacInfoForLon", "houseForLon", "starLimitForMag", "buildRequestParams",
  ]);
  const S = slice.exports;
  add("layers", "const", ["DEFAULT_LAYERS"], () => S.DEFAULT_LAYERS);
  add("layers", "const", ["LAYER_GROUPS"], () => S.LAYER_GROUPS);
  add("layers", "const", ["PROFESSIONAL_LAYERS"], () => S.PROFESSIONAL_LAYERS);
  add("layers", "const", ["SU28_SEQUENCE"], () => S.SU28_SEQUENCE);
  add("layers", "SU28_PALACE_COLORS", [], () => S.SU28_PALACE_COLORS.map((c) => ({ r: c.r, g: c.g, b: c.b })));
  const su28Names = ["角宿一", "角", "亢宿", "氐", "心宿二", "参宿", "觜", "unknown", "柳宿", "", null, "宿", "女宿"];
  for (const [i, name] of su28Names.entries()) {
    const item = name === null ? null : { id: `id${i}`, name };
    add("layers", "su28SequenceIndex", [jsonify(item)], () => S.su28SequenceIndex(item));
    add("layers", "su28DisplayName", [jsonify(item)], () => S.su28DisplayName(item));
  }
  for (let i = 0; i < 36; i += 1) {
    const a = range(0, 360), b = range(0, 360);
    add("layers", "circularMidpoint", [a, b], () => S.circularMidpoint(a, b));
    add("layers", "angularDistance", [a, b], () => S.angularDistance(a, b));
    add("layers", "houseDisplayName", [{ id: `House${(i % 12) + 1}`, name: `H${i}` }, i % 12], () => S.houseDisplayName({ id: `House${(i % 12) + 1}`, name: `H${i}` }, i % 12));
    add("layers", "normalizeDegrees", [a - 720], () => S.normalizeDegrees(a - 720));
    add("layers", "normalizeAzimuth", [a - 720], () => S.normalizeAzimuth(a - 720));
    add("layers", "toSkyVector", [{ altitudeAppa: (i % 2 === 0) ? b - 180 : undefined, altitudeTrue: b - 180, azimuth: a }, 760], () => S.toSkyVector({ altitudeAppa: (i % 2 === 0) ? b - 180 : undefined, altitudeTrue: b - 180, azimuth: a }, 760));
    add("layers", "zodiacInfoForLon", [a], () => S.zodiacInfoForLon(a));
  }
  for (const mag of [null, 1, 3.5, 4, 4.5, 5, 5.5, 6, 6.4, 6.5, 7, 0]) {
    add("layers", "starLimitForMag", [mag], () => S.starLimitForMag(mag));
  }
  add("layers", "starLimitForMag", ["4"], () => S.starLimitForMag("4"));
  for (const [lat, lon] of [["39N54", "116E24"], ["31度14", "121度28"], [39.9, 116.4], ["", ""], ["89S30", "179W50"]]) {
    add("layers", "observerFromData", [{ gpsLat: lat, gpsLat2: undefined, gpsLon: lon, lat, lon, jd: 2461330.5 }], () => S.observerFromData({ gpsLat: lat, gpsLon: lon, lat, lon, jd: 2461330.5 }));
  }
  const housesSample = Array.from({ length: 12 }, (_, i) => ({ id: `House${i + 1}`, lon: (270 + i * 30 + i * 1.5) % 360 }));
  for (let i = 0; i < 24; i += 1) {
    const lon = (i * 15 + 7) % 360;
    add("layers", "houseForLon", [lon, housesSample], () => S.houseForLon(lon, housesSample));
  }
  add("layers", "houseForLon", [10, []], () => S.houseForLon(10, []));
  const horizonPoints = Array.from({ length: 9 }, (_, i) => ({ altitudeAppa: i - 4, azimuth: i * 40 }));
  add("layers", "preferredVisiblePoint", [horizonPoints], () => S.preferredVisiblePoint(horizonPoints));
  add("layers", "preferredVisiblePoint", [[]], () => S.preferredVisiblePoint([]));
  add("layers", "allAboveHorizon", [horizonPoints], () => S.allAboveHorizon(horizonPoints));
  add("layers", "allAboveHorizon", [horizonPoints.slice(5)], () => S.allAboveHorizon(horizonPoints.slice(5)));
  for (const [viewMode, showBelow] of [["ground", false], ["ground", true], ["orbit", false]]) {
    for (const item of [
      { visibilityMode: "allAbove", lastProjectedSources: horizonPoints.slice(4) },
      { visibilityMode: "sourceAbove", lastProjectedSource: { altitudeAppa: -3 } },
      { visibilityMode: "sourceAbove", lastProjectedSource: { altitudeAppa: 12 } },
      { visibilityMode: null },
      null,
    ]) {
      add("layers", "shouldShowModeBoundItem", [jsonify(item), viewMode, showBelow], () => S.shouldShowModeBoundItem(item, viewMode, showBelow));
    }
  }
  add("layers", "buildRequestParams", [{ lat: { value: 39.9 }, lon: { value: 116.4 }, gpsLat: { value: 39.9 }, gpsLon: { value: 116.4 }, name: { value: "观测地" }, pos: { value: "北京" }, hsys: { value: 1 } },
    { format: (f) => (f === "YYYY/MM/DD" ? "2026/10/17" : "12:00:00"), ad: 1, zone: "+08:00" }, undefined],
    () => S.buildRequestParams({ lat: { value: 39.9 }, lon: { value: 116.4 }, gpsLat: { value: 39.9 }, gpsLon: { value: 116.4 }, name: { value: "观测地" }, pos: { value: "北京" }, hsys: { value: 1 } },
      { format: (f) => (f === "YYYY/MM/DD" ? "2026/10/17" : "12:00:00"), ad: 1, zone: "+08:00" }));

  // ③-3 七图层几何（原版构形方法在记录型宿主上执行）
  const sevenKeys = ["horizon", "equator", "ecliptic", "zodiacSectors", "houses", "su28Sectors", "beidou"];
  const allLayers = Object.assign({}, S.DEFAULT_LAYERS);
  sevenKeys.forEach((k) => { allLayers[k] = true; });
  const layerHostModule = await loadPackageModule("layerHost.js");
  const host = layerHostModule.createLayerHost({ layers: allLayers });
  const geometryMethods = makeGeometrySandbox(host, blocks, S, projection);
  layerHostModule.attachLayerMethods(host, geometryMethods, { hostFirst: false });
  const resetGeometry = () => layerHostModule.resetLayerRecord(host.record);
  const snapshotGeometry = () => layerHostModule.snapshotLayerRecord(host.record);

  const overlaySample = {
    horizon: { key: "horizon", label: "地平线", points: Array.from({ length: 73 }, (_, i) => ({ azimuth: i * 5, altitudeTrue: 0, altitudeAppa: 0 })) },
    meridian: { key: "meridian", label: "子午线", points: Array.from({ length: 35 }, (_, i) => ({ azimuth: 180, altitudeTrue: -80 + i * 5, altitudeAppa: -80 + i * 5 })) },
    equator: { key: "equator", label: "天赤道", points: Array.from({ length: 13 }, (_, i) => ({ ra: i * 30, decl: 0, altitudeTrue: -20 + i * 4, altitudeAppa: -20 + i * 4, azimuth: (i * 27) % 360 })) },
    ecliptic: { key: "ecliptic", label: "黄道", points: Array.from({ length: 13 }, (_, i) => ({ lon: i * 30, lat: 0, ra: i * 30, decl: 0, altitudeTrue: -10 + i * 3, altitudeAppa: -10 + i * 3, azimuth: (i * 29) % 360 })) },
    zodiac: Array.from({ length: 12 }, (_, s) => ({
      key: `zodiac-${s}`, label: ["白羊", "金牛", "双子", "巨蟹", "狮子", "处女", "天秤", "天蝎", "射手", "摩羯", "水瓶", "双鱼"][s],
      startLon: s * 30, endLon: s * 30 + 30,
      points: Array.from({ length: 6 }, (_, i) => ({ lon: s * 30 + i * 6, lat: 0, altitudeTrue: -30 + ((s * 6 + i) % 60), altitudeAppa: -30 + ((s * 6 + i) % 60), azimuth: ((s * 31 + i * 13) % 360) })),
    })),
    houses: Array.from({ length: 12 }, (_, i) => ({ id: `House${i + 1}`, name: `House${i + 1}`, lon: (270.76 + i * 30.2 + i * 0.3) % 360, altitudeTrue: -40 + i * 7, altitudeAppa: -40 + i * 7, azimuth: (i * 31) % 360 })),
  };
  add("layers", "createOverlayLines", [jsonify(overlaySample), { jd: 2461330.5, lat: 39.9, lon: 116.4 }], () => {
    resetGeometry();
    geometryMethods.createOverlayLines.call(host, overlaySample, { jd: 2461330.5, lat: 39.9, lon: 116.4 });
    return snapshotGeometry();
  });
  add("layers", "createHouseLabels", [jsonify(overlaySample.houses), { jd: 2461330.5, lat: 39.9, lon: 116.4 }, { name: "overlay-layer" }], () => {
    resetGeometry();
    geometryMethods.createHouseLabels.call(host, overlaySample.houses, { jd: 2461330.5, lat: 39.9, lon: 116.4 }, { name: "overlay-layer" });
    return snapshotGeometry();
  });
  add("layers", "createZodiacSectors", [jsonify(overlaySample.zodiac), { jd: 2461330.5, lat: 39.9, lon: 116.4 }], () => {
    resetGeometry();
    geometryMethods.createZodiacSectors.call(host, overlaySample.zodiac, { jd: 2461330.5, lat: 39.9, lon: 116.4 });
    return snapshotGeometry();
  });
  const su28Sample = ["角", "亢", "氐", "房", "心", "尾", "箕", "斗", "牛", "女", "虚", "危", "室", "壁", "奎", "娄", "胃", "昴", "毕", "觜", "参", "井", "鬼", "柳", "星", "张", "翼", "轸"]
    .map((name, i) => ({ id: `su28-${i}`, name: `${name}宿`, type: "Fixed Star", ra: (2.455 + i * 12.8) % 360, decl: -30 + ((i * 37) % 90), altitudeTrue: -20 + ((i * 11) % 60), altitudeAppa: -20 + ((i * 11) % 60), azimuth: (i * 12.9) % 360 }))
    .concat([{ id: "planet-marker", name: "火星", type: "Planet", ra: 100, decl: 10 }]);
  add("layers", "createSu28Sectors", [jsonify(su28Sample), { jd: 2461330.5, lat: 39.9, lon: 116.4 }], () => {
    resetGeometry();
    geometryMethods.createSu28Sectors.call(host, su28Sample, { jd: 2461330.5, lat: 39.9, lon: 116.4 });
    return snapshotGeometry();
  });
  const su28Shifted = su28Sample.slice(0, 28).map((item, i) => Object.assign({}, item, { ra: (item.ra + 180) % 360, decl: 70 - ((i * 5.3) % 140), altitudeAppa: 30 - ((i * 7) % 90) }));
  add("layers", "createSu28Sectors", [jsonify(su28Shifted), { jd: 2451545.0, lat: -33.9, lon: 151.2 }], () => {
    resetGeometry();
    geometryMethods.createSu28Sectors.call(host, su28Shifted, { jd: 2451545.0, lat: -33.9, lon: 151.2 });
    return snapshotGeometry();
  });
  add("layers", "createSu28Sectors", [[{ id: "solo", name: "角宿", type: "Fixed Star", ra: 10, decl: 5 }]], () => {
    resetGeometry();
    geometryMethods.createSu28Sectors.call(host, [{ id: "solo", name: "角宿", type: "Fixed Star", ra: 10, decl: 5 }], { jd: 2451545.0, lat: 0, lon: 0 });
    return snapshotGeometry();
  });
  add("layers", "createZodiacSectors", [[]], () => {
    resetGeometry();
    geometryMethods.createZodiacSectors.call(host, [], { jd: 2451545.0, lat: 0, lon: 0 });
    return snapshotGeometry();
  });
  const beidouSample = [{ id: "Dubhe", name: "天枢，大熊座α", ra: 166.3, decl: 61.6, altitudeTrue: 20, altitudeAppa: 20.1, azimuth: 30 },
    { id: "Merak", name: "天璇，大熊座β", ra: 165.9, decl: 56.4, altitudeTrue: 22, altitudeAppa: 22.1, azimuth: 28 },
    { id: "Phecda", name: "天玑，大熊座γ", ra: 178.4, decl: 53.7, altitudeTrue: 25, altitudeAppa: 25.1, azimuth: 25 },
    { id: "Megrez", name: "天权，大熊座δ", ra: 183.9, decl: 57.0, altitudeTrue: 27, altitudeAppa: 27.1, azimuth: 22 },
    { id: "Alioth", name: "玉衡，大熊座ε", ra: 193.5, decl: 55.96, altitudeTrue: 30, altitudeAppa: 30.1, azimuth: 18 },
    { id: "Mizar", name: "开阳，大熊座ζ", ra: 200.98, decl: 54.9, altitudeTrue: 32, altitudeAppa: 32.1, azimuth: 15 },
    { id: "Alkaid", name: "摇光，大熊座η", ra: 206.9, decl: 49.3, altitudeTrue: 35, altitudeAppa: 35.1, azimuth: 12 }];
  add("layers", "createTraditionalLayer", ["beidou", jsonify(beidouSample), { r: 0.52, g: 0.82, b: 1 }, 6.2], () => {
    resetGeometry();
    geometryMethods.createTraditionalLayer.call(host, "beidou", beidouSample, { r: 0.52, g: 0.82, b: 1 }, 6.2);
    return snapshotGeometry();
  });
  add("layers", "createTraditionalLayer", ["su28", jsonify(su28Sample), { r: 0.9, g: 0.68, b: 0.36 }, 4.8], () => {
    resetGeometry();
    geometryMethods.createTraditionalLayer.call(host, "su28", su28Sample, { r: 0.9, g: 0.68, b: 0.36 }, 4.8);
    return snapshotGeometry();
  });

  // ③-4 图层门控（layerAllowsMesh / magVisible：原版类方法，以假宿主 this 执行）
  const hostMethods = evalOriginalSlice(blocks, ["magVisible", "layerAllowsMesh", "clamp", "STAR_MAG_LIMIT_MIN", "STAR_MAG_LIMIT_MAX"]);
  const H = hostMethods.exports;
  const gateCases = [
    { layers: allLayers, mesh: { name: "horizon", parent: { name: "overlay-layer" } } },
    { layers: allLayers, mesh: { name: "meridian", parent: { name: "overlay-layer" } } },
    { layers: Object.assign({}, allLayers, { horizon: false }), mesh: { name: "horizon", parent: { name: "overlay-layer" } } },
    { layers: Object.assign({}, allLayers, { equator: false }), mesh: { name: "equator", parent: { name: "overlay-layer" } } },
    { layers: allLayers, mesh: { name: "ecliptic", parent: { name: "overlay-layer" } } },
    { layers: Object.assign({}, allLayers, { ecliptic: false }), mesh: { name: "ecliptic", parent: { name: "overlay-layer" } } },
    { layers: Object.assign({}, allLayers, { houses: false }), mesh: { name: "house-House1", parent: { name: "overlay-layer" } } },
    { layers: allLayers, mesh: { name: "house-label-2", parent: { name: "overlay-layer" } } },
    { layers: Object.assign({}, allLayers, { su28Sectors: false }), mesh: { name: "su28-sector-角宿", parent: { name: "su28-sector-layer" } } },
    { layers: allLayers, mesh: { name: "su28-sector-角宿", parent: { name: "su28-sector-layer" } } },
    { layers: Object.assign({}, allLayers, { zodiacSectors: false }), mesh: { name: "zodiac-3", parent: { name: "zodiac-sector-layer" } } },
    { layers: allLayers, mesh: { name: "zodiac-3", parent: { name: "zodiac-sector-layer" } } },
    { layers: Object.assign({}, allLayers, { beidou: false }), mesh: { name: "beidou-Dubhe", parent: { name: "beidou-layer" } } },
    { layers: allLayers, mesh: { name: "beidou-line", parent: { name: "beidou-layer" } } },
    { layers: allLayers, mesh: { name: "stars-1", parent: { name: "stars-layer" } } },
    { layers: null, mesh: null },
  ];
  for (const gc of gateCases) {
    add("layers", "layerAllowsMesh", [jsonify(gc.mesh), jsonify(gc.layers)], () => H.layerAllowsMesh.call({ layers: gc.layers }, gc.mesh));
  }
  for (const [magLimit, mag] of [[4, 3.9], [4, 4], [4, 4.1], [6.5, 6.4], [6.5, 7], [1, 0.5]]) {
    add("layers", "magVisible", [mag, magLimit], () => H.magVisible.call({ magLimit }, mag));
  }

  // ④ 真实后端契约采样（python 直执行未改动原版）
  let backendSample = null;
  let backendError = "";
  try {
    backendSample = pythonBackendSample();
  } catch (error) {
    backendError = String((error && error.message) || error);
  }

  // ⑤ 落盘 fixture
  const out = {
    schema: "planetarium-original-source-oracle/v1",
    meta: {
      basis: "原版 astrostudyui/src 未改动 JS/python 直执行：投影为 esbuild 执行原版模块；图层逻辑为 vm 内执行 PlanetariumBabylon.js 的逐字切片（BABYLON 仅 Color3/Vector3/MeshBuilder 记录器 stub，几何由原版函数真实计算）；后端样本由 python 直执行未改动 webplanetariumsrv.py 天文函数（cherrypy 仅存根框架）。",
      originalRoot: "Horosa-Web-App-comprehensively-improved-Windows/local/workspace/Horosa-Web-55c75c5b088252fbd718afeffa6d5bcb59254a0c/astrostudyui/src",
      headerBegin: HEADER_BEGIN,
      bodyMark: BODY_MARK,
      testFile: "web/tests/planetarium-original-source-parity.test.ts",
      layerKeys: sevenKeys,
      files,
      endpointContract: {
        originalEndpoint: "POST ${ServerRoot}/planetarium/state（services/planetarium.js；webplanetariumsrv.py:783 state()）",
        requestParams: ["date", "time", "ad", "zone", "lat", "lon", "gpsLat", "gpsLon", "name", "pos", "hsys", "zodiacal", "siderealAyanamsa", "doubingSu28", "southchart", "starLimit", "includeOverlays", "includeTraditions", "includeRiseSet", "includeTrails", "trailDays", "trailStep"],
        responseSections: ["observer", "bodies", "stars", "overlays", "traditions", "sky", "meta", "events(门控)", "trails(门控)"],
        sevenLayerFields: {
          horizon: "overlays.horizon.points / overlays.meridian.points",
          equator: "overlays.equator.points",
          ecliptic: "overlays.ecliptic.points",
          zodiacSectors: "overlays.zodiac[12]（points + startLon/endLon + label）",
          houses: "overlays.houses[12]（lon + 地平坐标）",
          su28Sectors: "traditions.su28[28]（type==='Fixed Star' 的 ra/decl 排序分区间）",
          beidou: "traditions.beidou[7]",
        },
        mobileMapping: {
          bodies: "Rust chart3d（瑞士星历 bodies，swiss-ephemeris）",
          houses: "Rust calculate_chart kind=astrology（真实宫头 cusps）",
          su28Sectors: "Rust astro_predictive_native method=harmonic（chart.fixedStarSu28 真实距星）",
          beidou: "无 Rust 生产者 → 显式未取数（fail-closed）",
          horizonEquatorEclipticZodiac: "恒定球面几何（alt=0 圈 / decl=0 圈 / lat=0 大圆 / 黄经 30° 分带），投影走原版 planetariumProjection.js",
        },
      },
      backendContract: backendSample ? {
        sampledBy: "python 直执行未改动 webplanetariumsrv.py（swisseph 2.10.03 + flatlib PerChart）",
        request: backendSample.requestParams,
        sample: backendSample,
      } : { error: backendError },
      caseCount: cases.length,
    },
    cases,
  };
  fs.writeFileSync(FIXTURE, JSON.stringify(out));
  console.log("PLANETARIUM", cases.length, "cases;", Object.keys(files).length, "vendored files");
  for (const [name, meta] of Object.entries(files)) {
    console.log(" ", name, meta.kind, meta.originalSha256.slice(0, 12), meta.kind === "extracted-js" ? `extract=${meta.extractSha256.slice(0, 12)} blocks=${meta.blocks.length} ops=${meta.normalizations.length}` : `ops=${meta.normalizations.length}`);
  }
  console.log("  backend sample:", backendSample ? `bodies=${backendSample.bodies.length} su28=${backendSample.traditions.su28.length} beidou=${backendSample.traditions.beidou.length} houses=${backendSample.overlays.houses.length}` : `FAILED ${backendError}`);
})().catch((error) => { console.error(error); process.exitCode = 1; });

function babylonStubColor(r, g, b) { return { r, g, b }; }
