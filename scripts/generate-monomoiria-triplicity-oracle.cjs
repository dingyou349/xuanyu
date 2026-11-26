// 占星·古典页「单度主星 · 三分序（保罗式）」的原版金标。
//
// 原版链路（星阙 Windows）：
//   `astrostudyui/src/divination/data/monomoiriaTriplicity.js` 为纯前端派生模块，
//   仅依赖同目录 `hellenisticData.json` 的 `triplicity.Dorothean` 表；
//   原版 `components/astro/AstroInfo.js::monoOf` 在 monomoiriaSystem==='triplicity' 时调用它。
// 本脚本：把原版模块的函数体逐字提取（三个函数原样求值，不改一个字符），
//   注入原版 JSON 中的 Dorothean 表，在真实 JS 引擎里对
//   黄经全周网格 × 昼/夜 两态全量执行，冻结成金标（含两个原版文件的 sha256 供复核）。
//
// 运行：node scripts/generate-monomoiria-triplicity-oracle.cjs
// 产出：web/tests/fixtures/monomoiria-triplicity-oracle.json
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const vm = require("vm");

const repoRoot = path.join(__dirname, "..");
const FIXTURE = path.join(repoRoot, "web", "tests", "fixtures", "monomoiria-triplicity-oracle.json");

const wsRoot = path.join(
  process.env.USERPROFILE,
  "Desktop",
  "Horosa",
  "Horosa-Web-App-comprehensively-improved-Windows",
  "local",
  "workspace",
  "Horosa-Web-55c75c5b088252fbd718afeffa6d5bcb59254a0c",
);
const srcDir = path.join(wsRoot, "astrostudyui", "src", "divination", "data");
const moduleJs = path.join(srcDir, "monomoiriaTriplicity.js");
const dataJson = path.join(srcDir, "hellenisticData.json");

const sha256 = (buf) => crypto.createHash("sha256").update(buf).digest("hex");
const moduleBytes = fs.readFileSync(moduleJs);
const dataBytes = fs.readFileSync(dataJson);
const moduleSrc = moduleBytes.toString("utf8");

// ── 逐字提取三个函数体（含注释）─────────────────────────────────────
const funcs = ["signElementIndex", "triplicityRuler", "monomoiriaTriplicity"].map((name) => {
  const re = new RegExp(`//[^\\n]*\\n(?=function ${name}\\()|function ${name}\\([\\s\\S]*?\\n\\}`, "g");
  const m = moduleSrc.match(new RegExp(`function ${name}\\([\\s\\S]*?\\n\\}`));
  if (!m) throw new Error(`未能从原版提取函数 ${name}`);
  return m[0];
});
// 元素循环常量也必须来自原版
const cycleMatch = moduleSrc.match(/const ELEMENT_CYCLE = \[[^\]]*\];/);
if (!cycleMatch) throw new Error("未能从原版提取 ELEMENT_CYCLE");

const triplicity = JSON.parse(dataBytes.toString("utf8")).triplicity;
if (!triplicity || !triplicity.Dorothean) throw new Error("原版 hellenisticData.json 缺少 triplicity.Dorothean");

// ── 在沙箱中原样执行 ────────────────────────────────────────────────
const sandboxSrc = `
${cycleMatch[0]}
${funcs.join("\n\n")}
`;
const sandbox = { TRIPLICITY: triplicity, result: null };
vm.createContext(sandbox);
vm.runInContext(sandboxSrc + "\nresult = monomoiriaTriplicity;", sandbox);
const monomoiriaTriplicity = sandbox.result;

// ── 全周网格 × 昼/夜 ───────────────────────────────────────────────
const cases = [];
for (let i = 0; i < 3600; i += 1) {
  const lon = i / 10; // 0.0, 0.1, ... 359.9
  for (const isDiurnal of [true, false]) {
    cases.push({ lon, isDiurnal, lord: monomoiriaTriplicity(lon, isDiurnal) });
  }
}
// 边界与负值样例同样必须逐字一致
for (const lon of [-0.1, -12.5, 360, 359.999, 30, 59.999, 60, 89.999, 90, 200.5, 270, 359.99]) {
  for (const isDiurnal of [true, false]) {
    cases.push({ lon, isDiurnal, lord: monomoiriaTriplicity(lon, isDiurnal) });
  }
}

const out = {
  source: {
    module: "astrostudyui/src/divination/data/monomoiriaTriplicity.js",
    moduleSha256: sha256(moduleBytes),
    data: "astrostudyui/src/divination/data/hellenisticData.json",
    dataSha256: sha256(dataBytes),
  },
  note: "单度主星三分序（保罗式/Dorothean 三主表）原版逐字执行金标：lon 0..359.9 步长 0.1 × {昼,夜} 共 7200 例 + 12 组边界样例。",
  cases,
};
fs.mkdirSync(path.dirname(FIXTURE), { recursive: true });
fs.writeFileSync(FIXTURE, JSON.stringify(out, null, 1) + "\n");
console.log(`已写出 ${FIXTURE}：${cases.length} 例（module sha256=${out.source.moduleSha256.slice(0, 12)}…）`);
