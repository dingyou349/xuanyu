// 从随包真实库 public/data/xuanshi/*.json 派生玄学史「离线兜底」资产。
//
// 背景：此前的 FALLBACK_CORE / FALLBACK_MAP_POINTS 是手写子集，与真实库不符
// （histories_count 写 36 而真实 177；西安 580/108.93/34.27 而真实 610/108.95/34.34）——
// 后端不可用时用户会看到编造数字。现由本脚本按 src/xuanshi/fallbackDerive.js 的登记规则派生，
// 测试 tests/xuanshi-content-contracts-unit.test.ts 用同一规则重推导校验，保证兜底与真实库不漂移。
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const esbuild = require("../web/node_modules/esbuild");

const webRoot = path.join(__dirname, "..", "web");
const dataRoot = path.join(webRoot, "public", "data", "xuanshi");
const outRoot = path.join(webRoot, "src", "assets", "xuanshi");

async function loadDeriver() {
  const output = await esbuild.build({
    entryPoints: [path.join(webRoot, "src", "xuanshi", "fallbackDerive.js")],
    bundle: true, write: false, platform: "node", format: "cjs", target: "node20",
    logLevel: "silent",
  });
  const mod = { exports: {} };
  new Function("module", "exports", output.outputFiles[0].text)(mod, mod.exports);
  return mod.exports;
}

const read = (name) => JSON.parse(fs.readFileSync(path.join(dataRoot, name), "utf8"));
const sha = (name) => crypto.createHash("sha256").update(fs.readFileSync(path.join(dataRoot, name))).digest("hex");

async function main() {
  const { deriveCoreFallback, deriveMapPoints, XUANSHI_FALLBACK_SLICES } = await loadDeriver();
  fs.mkdirSync(outRoot, { recursive: true });

  const core = read("xuanshi_core.json");
  const map = read("map_points.json");
  const timeline = read("timeline_data.json");
  const facets = read("facets_data.json");

  const assets = {
    "fallback_core.json": deriveCoreFallback(core),
    "fallback_map_points.json": deriveMapPoints(map),
    "fallback_timeline.json": timeline,
    "fallback_facets.json": facets,
  };
  const meta = {
    generatedBy: "scripts/generate-xuanshi-fallback-assets.cjs",
    rule: "src/xuanshi/fallbackDerive.js（切片 + *_json 解析；数值逐字照录真实库）",
    slices: XUANSHI_FALLBACK_SLICES,
    sources: {
      "xuanshi_core.json": sha("xuanshi_core.json"),
      "map_points.json": sha("map_points.json"),
      "timeline_data.json": sha("timeline_data.json"),
      "facets_data.json": sha("facets_data.json"),
    },
  };
  for (const [name, value] of Object.entries(assets)) {
    fs.writeFileSync(path.join(outRoot, name), JSON.stringify(value) + "\n", "utf8");
  }
  fs.writeFileSync(path.join(outRoot, "fallback_provenance.json"), JSON.stringify(meta, null, 2) + "\n", "utf8");
  const sizes = Object.keys(assets).map((n) => `${n}=${fs.statSync(path.join(outRoot, n)).size}B`).join(" ");
  console.log(`xuanshi fallback assets -> ${outRoot}: ${sizes}`);
}

main().catch((e) => { console.error(e); process.exit(1); });
