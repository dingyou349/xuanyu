// Independently execute the untouched Windows 六壬 core:
//   - 四课/天地盘/月将/贵人: `sanshi/SanShiUnitedMain.js` 的
//     getChartYue / buildLiuRengLayout / buildKeData / buildSanChuan **原始函数体**（逐字提取执行）
//   - 三传（九宗门）: 原版 `liureng/ChuangChart.js` 原文
// Only drawing/UI imports of ChuangChart are shimmed; SanShiUnitedMain.js is never modified
// (its function bodies are sliced out and executed in an isolated harness).
//
// The same extracted function bodies are written to web/src/platform/liureng/liurenCore.js,
// so the mobile runtime uses the original text verbatim.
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
const liurengDir = path.join(workspace, "components", "liureng");
const sanshiDir = path.join(workspace, "components", "sanshi");

const FUNCTIONS = ["getChartYue", "buildLiuRengLayout", "buildKeData", "buildSanChuan"];

function extractFunction(source, name) {
  const marker = `export function ${name}(`;
  const start = source.indexOf(marker);
  if (start < 0) throw Error(`original function ${name} not found`);
  const head = source.slice(0, start);
  const startLine = head.split("\n").length;
  const rest = source.slice(start).split("\n");
  let endLine = -1;
  for (let i = 1; i < rest.length; i++) {
    if (rest[i] === "}") { endLine = startLine + i; break; }
  }
  if (endLine < 0) throw Error(`original function ${name} end not found`);
  const lines = source.split("\n");
  return {
    text: lines.slice(startLine - 1, endLine).join("\n"),
    startLine,
    endLine,
  };
}

const mainSource = fs.readFileSync(path.join(sanshiDir, "SanShiUnitedMain.js"), "utf8").split(String.fromCharCode(13)).join("");
const extracted = {};
for (const name of FUNCTIONS) extracted[name] = extractFunction(mainSource, name);
const mainHash = crypto.createHash("sha256").update(mainSource).digest("hex");

const chuangSource = fs.readFileSync(path.join(liurengDir, "ChuangChart.js"));
const lrConstSource = fs.readFileSync(path.join(liurengDir, "LRConst.js"));
const shenJiangSource = fs.readFileSync(path.join(liurengDir, "LRShenJiangDoc.js"));
const hashes = {
  "SanShiUnitedMain.js": mainHash,
  "ChuangChart.js": crypto.createHash("sha256").update(chuangSource).digest("hex"),
  "LRConst.js": crypto.createHash("sha256").update(lrConstSource).digest("hex"),
  "LRShenJiangDoc.js": crypto.createHash("sha256").update(shenJiangSource).digest("hex"),
};
const extractedText = FUNCTIONS.map((name) => extracted[name].text).join("\n\n");
const normalizedHash = (file, pairs) => {
  let text = fs.readFileSync(path.join(liurengDir, file), "utf8");
  for (const [a, b] of pairs) text = text.split(a).join(b);
  return crypto.createHash("sha256").update(text).digest("hex");
};
const normalizedFiles = {
  "LRConst.js": normalizedHash("LRConst.js", [["'../../constants/AstroConst'", "'./shims/astroConst.js'"]]),
  "ChuangChart.js": normalizedHash("ChuangChart.js", [
    ["import * as AstroConst from '../../constants/AstroConst';", "import * as AstroConst from './shims/astroConst.js';"],
    ["import {randomStr, creatTooltip,} from '../../utils/helper';", "import {randomStr, creatTooltip} from './shims/helper.js';"],
    ["import { drawPath, drawTextH, drawTextV} from '../graph/GraphHelper';", "import { drawPath, drawTextH, drawTextV } from './shims/graphHelper.js';"],
    ["import * as LRConst from './LRConst';", "import * as LRConst from './LRConst.js';"],
    ["import { buildLiuRengHouseTipObj, buildLiuRengShenTipObj, } from './LRShenJiangDoc';", "import { buildLiuRengHouseTipObj, buildLiuRengShenTipObj } from './LRShenJiangDoc.js';"],
  ]),
  "LRShenJiangDoc.js": normalizedHash("LRShenJiangDoc.js", []),
};

const astroConstShim = `export const AstroColor={Stroke:'#cbd5e1'};
export const LIST_SIGNS=['Aries','Taurus','Gemini','Cancer','Leo','Virgo','Libra','Scorpio','Sagittarius','Capricorn','Aquarius','Pisces'];
export const SUN='Sun';
const _SIGNS=['Aries','Taurus','Gemini','Cancer','Leo','Virgo','Libra','Scorpio','Sagittarius','Capricorn','Aquarius','Pisces'];
AstroColor.SignFill=Object.fromEntries(_SIGNS.map((s)=>[s,'#94a3b8']));
for(const s of _SIGNS)AstroColor[s]='#94a3b8';`;
const helperShim = `export function randomStr(){return 'x';}
export function creatTooltip(){return null;}`;
const graphShim = `export function drawPath(){}
export function drawTextH(){}
export function drawTextV(){}`;

const plugin = {
  name: "liureng-ui-shims",
  setup(build) {
    build.onResolve({ filter: /constants\/AstroConst$/ }, () => ({ path: "astro", namespace: "liu" }));
    build.onResolve({ filter: /utils\/helper$/ }, () => ({ path: "helper", namespace: "liu" }));
    build.onResolve({ filter: /graph\/GraphHelper$/ }, () => ({ path: "graph", namespace: "liu" }));
    build.onLoad({ filter: /.*/, namespace: "liu" }, (args) => ({
      contents: args.path === "astro" ? astroConstShim : args.path === "helper" ? helperShim : graphShim,
      loader: "js",
    }));
  },
};

// 移动端运行时副本：只依赖已 vendored 的 LRConst/ChuangChart。
function writeMobileCore() {
  const header = `/**
 * 六壬核心（原版函数体逐字提取）。
 *
 * 来源：星阙 Windows \`components/sanshi/SanShiUnitedMain.js\` 的原始函数体，
 * 由 scripts/generate-liureng-original-source-oracle.cjs 按行号精确提取
 * （本文件为生成产物，请勿手改；原始文件 SHA256 ${mainHash}）。
 * 三传由原版 \`liureng/ChuangChart.js\` 原文计算。
 *
 * 提取行号：${FUNCTIONS.map((n) => `${n} ${extracted[n].startLine}-${extracted[n].endLine}`).join("；")}
 */
import * as AstroConst from './shims/astroConst.js';
import * as LRConst from './LRConst.js';
import ChuangChart from './ChuangChart.js';

${extractedText}
`;
  const target = path.join(__dirname, "..", "web", "src", "platform", "liureng", "liurenCore.js");
  fs.writeFileSync(target, header, "utf8");
  return target;
}

async function main() {
  const coreTarget = writeMobileCore();

  const harness = `
import * as LRConst from ${JSON.stringify(path.join(liurengDir, "LRConst.js").replace(/\\/g, "/"))};
import ChuangChart from ${JSON.stringify(path.join(liurengDir, "ChuangChart.js").replace(/\\/g, "/"))};
const AstroConst = { AstroColor: { Stroke: '#cbd5e1', SignFill: {}, ...Object.fromEntries(['Aries','Taurus','Gemini','Cancer','Leo','Virgo','Libra','Scorpio','Sagittarius','Capricorn','Aquarius','Pisces'].map((s)=>[s,'#94a3b8'])) }, LIST_SIGNS: ['Aries','Taurus','Gemini','Cancer','Leo','Virgo','Libra','Scorpio','Sagittarius','Capricorn','Aquarius','Pisces'], SUN: 'Sun' };

${extractedText}
`;
  const bundle = await esbuild.build({
    stdin: { contents: harness, resolveDir: sanshiDir, sourcefile: "original-liureng-core.js", loader: "js" },
    bundle: true, write: false, platform: "node", format: "cjs", target: "node20",
    nodePaths: [path.resolve(__dirname, "../web/node_modules")], plugins: [plugin],
  });
  const outPath = path.join(sanshiDir, "__liureng_oracle.cjs");
  const mod = new Module(outPath);
  mod.filename = outPath;
  mod.paths = module.paths;
  mod._compile(bundle.outputFiles[0].text, outPath);
  const { getChartYue, buildLiuRengLayout, buildKeData, buildSanChuan } = mod.exports;

  const GAN = Array.from("甲乙丙丁戊己庚辛壬癸");
  const ZHI = Array.from("子丑寅卯辰巳午未申酉戌亥");
  const SIGNS = ["Aries", "Taurus", "Gemini", "Cancer", "Leo", "Virgo", "Libra", "Scorpio", "Sagittarius", "Capricorn", "Aquarius", "Pisces"];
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
  const sha = (v) => crypto.createHash("sha256").update(canonical(v)).digest("hex");

  const cases = [];
  let fullQuota = 16;
  let index = 0;
  for (let g = 0; g < 60; g++) {
    const dayGanZi = GAN[g % 10] + ZHI[g % 12];
    for (const hourZhi of ZHI) {
      for (const guirengType of [0, 1, 2, 3, 4]) {
        const sign = SIGNS[(g + ZHI.indexOf(hourZhi)) % 12];
        const isDiurnal = (g + ZHI.indexOf(hourZhi)) % 2 === 0;
        const chart = {
          objects: [{ id: "Sun", sign, lon: 15 }],
          isDiurnal,
          nongli: { dayGanZi, time: "甲" + hourZhi, monthGanZi: "丙寅" },
        };
        const layout = buildLiuRengLayout(chart, guirengType);
        const ke = buildKeData(layout, chart);
        const san = buildSanChuan(layout, ke.raw, chart, null);
        const input = { dayGanZi, hourZhi, guirengType, sign, isDiurnal };
        const record = {
          input,
          yue: layout?.yue,
          timezi: layout?.timezi,
          guizi: layout?.guizi,
          layoutSha: sha(layout),
          keSha: sha(ke),
          sanChuanSha: sha(san),
        };
        if (fullQuota > 0 && g % 7 === 0 && guirengType === 2) {
          fullQuota -= 1;
          record.full = { layout, ke, sanChuan: san };
        }
        cases.push(record);
        index += 1;
      }
    }
  }

  const payload = {
    schema: 1,
    meta: {
      basis: "Windows SanShiUnitedMain.js original function bodies (verbatim slices) + original liureng/ChuangChart.js",
      originalFiles: hashes,
      normalizedFiles,
      mobileCoreSha256: crypto.createHash("sha256").update(fs.readFileSync(coreTarget)).digest("hex"),
      extraction: Object.fromEntries(FUNCTIONS.map((n) => [n, [extracted[n].startLine, extracted[n].endLine]])),
      caseCount: cases.length,
      fullCaseCount: cases.filter((c) => c.full).length,
      canonicalRule: "recursively sorted object keys, JSON.stringify",
    },
    cases,
  };
  const target = path.join(__dirname, "..", "web", "tests", "fixtures", "liureng-original-source-oracle.json");
  fs.writeFileSync(target, JSON.stringify(payload) + "\n", "utf8");
  console.log(`liureng oracle: ${cases.length} cases / ${payload.meta.fullCaseCount} full -> ${target} (${fs.statSync(target).size} bytes); mobile core -> ${coreTarget}`);
}

main().catch((e) => { console.error(e); process.exit(1); });
