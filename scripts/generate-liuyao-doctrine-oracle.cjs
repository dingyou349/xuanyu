// Independently execute the untouched Windows 《断易天机》断语库
// (astrostudyui/src/components/gua/data/tianjiDoctrine.js) and its access layer
// (liuyaoDoctrineCache.js) to freeze goldens for the port. No shims: both files
// are dependency-free apart from lunar/locale-free plain data.
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const Module = require("module");
const esbuild = require("../web/node_modules/esbuild");

const workspace = path.join(
  process.env.USERPROFILE, "Desktop", "Horosa",
  "Horosa-Web-App-comprehensively-improved-Windows", "local", "workspace",
  "Horosa-Web-55c75c5b088252fbd718afeffa6d5bcb59254a0c", "astrostudyui", "src",
);
const base = path.join(workspace, "components", "gua", "data");

async function load() {
  const entry = `import * as D from "./tianjiDoctrine.js";
import * as C from "./liuyaoDoctrineCache.js";
import * as Z from "./tianjiZhanleiCore.js";
import * as G from "./tianjiGuaLore.js";
module.exports = { D, C, Z, G };`;
  const bundle = await esbuild.build({
    stdin: { contents: entry, resolveDir: base, sourcefile: "original-liuyao-doctrine.js", loader: "js" },
    bundle: true, write: false, platform: "node", format: "cjs", target: "node20",
    nodePaths: [path.resolve(__dirname, "../web/node_modules")], logLevel: "silent",
  });
  const outPath = path.join(base, "__liuyao_doctrine_oracle.cjs");
  const mod = new Module(outPath);
  mod.filename = outPath;
  mod.paths = module.paths;
  mod._compile(bundle.outputFiles[0].text, outPath);
  return mod.exports;
}

async function main() {
  const { D, C, Z, G } = await load();
  const DOCTRINE = D.DOCTRINE;
  if (!DOCTRINE || typeof DOCTRINE !== "object") throw Error("原版 tianjiDoctrine 未导出 DOCTRINE");

  const sha = (rel) => crypto.createHash("sha256")
    .update(fs.readFileSync(path.join(base, rel))).digest("hex");

  const menRows = Object.keys(DOCTRINE).map((men) => {
    const rows = DOCTRINE[men] || [];
    return {
      men,
      count: rows.length,
      first: rows[0] ? { source: rows[0].source || "", text: rows[0].text || "" } : null,
      last: rows.length > 1 ? { source: rows[rows.length - 1].source || "", text: rows[rows.length - 1].text || "" } : null,
      withText: rows.filter((r) => r && typeof r.text === "string" && r.text.trim()).length,
    };
  });
  const totalRows = menRows.reduce((n, m) => n + m.count, 0);

  // 访问层：askType → 有界摘要（与 UI/AI 快照同一真值源）
  const summaries = {};
  for (const askType of Object.keys(C.ASK_TO_DOCTRINE)) {
    summaries[askType] = JSON.parse(JSON.stringify(C.doctrineSummaryFor(askType, DOCTRINE)));
  }
  // 边界：未知 askType / 空 doctrine
  summaries.__unknownAskType = JSON.parse(JSON.stringify(C.doctrineSummaryFor("__nope__", DOCTRINE)));
  summaries.__emptyDoctrine = JSON.parse(JSON.stringify(C.doctrineSummaryFor("self", {})));

  // 专用对照卡集（占类页即时可用部分）+ 本卦历史占例
  const zhanleiKeys = Object.keys(Z).filter((k) => k === k.toUpperCase());
  const cards = {};
  for (const key of zhanleiKeys) {
    const value = Z[key];
    cards[key] = value === undefined ? null : JSON.parse(JSON.stringify(value));
  }
  const loreSample = {};
  for (const name of Object.keys(G.GUA_LORE || {}).slice(0, 20)) {
    loreSample[name] = JSON.parse(JSON.stringify(G.GUA_LORE[name]));
  }

  const payload = {
    schema: 1,
    meta: {
      basis: "Windows astrostudyui/src/components/gua/data/{tianjiDoctrine,liuyaoDoctrineCache,tianjiZhanleiCore,tianjiGuaLore}.js executed untouched via esbuild",
      originalFiles: {
        "tianjiDoctrine.js": sha("tianjiDoctrine.js"),
        "liuyaoDoctrineCache.js": sha("liuyaoDoctrineCache.js"),
        "tianjiZhanleiCore.js": sha("tianjiZhanleiCore.js"),
        "tianjiGuaLore.js": sha("tianjiGuaLore.js"),
      },
      menCount: menRows.length,
      totalRows,
      askTypes: Object.keys(C.ASK_TO_DOCTRINE).length,
    },
    men: menRows,
    summaries,
    cards,
    loreSample,
    loreCount: Object.keys(G.GUA_LORE || {}).length,
  };

  // 寻物方位小盘（刘曜castPad 纯函数段）：按原文提取段执行，冻结方向合成结果
  const vm = require("vm");
  const castPadPath = path.join(workspace, "components", "guazhan", "LiuYaoCastPad.js");
  const castPadSrc = fs.readFileSync(castPadPath, "utf8");
  const segStart = castPadSrc.indexOf("const XIANTIAN_FANG");
  const segEnd = castPadSrc.indexOf("export function LiuYaoXunWu");
  if (segStart < 0 || segEnd < 0 || segEnd <= segStart) throw Error("寻物方位纯函数段提取失败");
  const xunWuSeg = castPadSrc.slice(segStart, segEnd);
  const xunWu = vm.runInNewContext(
    xunWuSeg.replace(/^export /gm, "") + String.fromCharCode(10) + "({ xunWuCompute })",
    { console } , { timeout: 5000 },
  ).xunWuCompute;
  const xunWuCases = [];
  const LINESETS = [
    [1, 0, 1, 0, 1, 0], [0, 0, 0, 0, 0, 0], [1, 1, 1, 1, 1, 1],
    [1, 1, 0, 0, 1, 1], [0, 1, 1, 1, 0, 0], [1, 0, 0, 1, 1, 0],
    [1, 1, 0, 1, 0, 0], [0, 0, 1, 1, 1, 0], [1, 0, 0, 0, 1, 1], [0, 1, 0, 1, 0, 1],
  ];
  for (const lines of LINESETS) {
    xunWuCases.push({ lines, expected: JSON.parse(JSON.stringify(xunWu(lines))) });
  }
  for (const bad of [[], [1, 0], [1, 0, 1, 0, 1], null, [1, 0, 1, 0, 1, 0, 1]]) {
    xunWuCases.push({ lines: bad, expected: JSON.parse(JSON.stringify(xunWu(bad))) });
  }
  payload.xunWu = {
    sourceFile: "components/guazhan/LiuYaoCastPad.js",
    sourceSha256: crypto.createHash("sha256").update(fs.readFileSync(castPadPath)).digest("hex"),
    segmentSha256: crypto.createHash("sha256").update(xunWuSeg).digest("hex"),
    segment: "const XIANTIAN_FANG … export function LiuYaoXunWu 之前",
    cases: xunWuCases,
  };

  const target = path.join(__dirname, "..", "web", "tests", "fixtures", "liuyao-doctrine-original-source-oracle.json");
  fs.writeFileSync(target, JSON.stringify(payload) + "\n", "utf8");
  console.log(`liuyao doctrine oracle: ${menRows.length} 门 / ${totalRows} 条 / ${Object.keys(summaries).length} 摘要 -> ${target} (${fs.statSync(target).size} bytes)`);
  void C.setDoctrine;
}

main().catch((e) => { console.error(e); process.exit(1); });
