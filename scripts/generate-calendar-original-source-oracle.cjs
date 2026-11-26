// Independently execute the untouched Windows 黄历/通书/年吉凶 modules
// (astrostudyui/src/components/calendar/*.js) to freeze goldens.
// Only `utils/perfFlags` is shimmed (flagEnabled defaults to true, same as original without localStorage);
// the original fengshui/zeri dependency is executed untouched.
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
const base = path.join(workspace, "components", "calendar");

const FILES = ["huangliDay.js", "yearAuspicious.js", "tongshuData.js", "tongshuSchools.js",
  "tongshu/donggong.js", "tongshu/donggongData.js", "tongshu/qimenData.js", "tongshu/qimenDieShu.js",
  "tongshu/sanyuanData.js", "tongshu/sanyuanLiexiu.js", "tongshu/wutu.js",
  "tongshu/xuankong.js", "tongshu/xuankongData.js"];
const hashes = {};
const normalized = {};
const normalize = (raw) => raw.toString("utf8")
  .replace("'../fengshui/zeri'", "'../fengshui/zeri.js'")
  .replace("'../../utils/perfFlags'", "'./perfFlags.js'")
  .replace("'../fengshui/fengshuiData'", "'../fengshui/fengshuiData.js'")
  .replace("'../huangliDay'", "'../huangliDay.js'");
for (const f of FILES) {
  const raw = fs.readFileSync(path.join(base, f));
  hashes[f] = crypto.createHash("sha256").update(raw).digest("hex");
  normalized[f] = crypto.createHash("sha256").update(normalize(raw)).digest("hex");
}

const flagShim = `export function flagEnabled(){return true;}`;
const plugin = {
  name: "calendar-perf-shim",
  setup(build) {
    build.onResolve({ filter: /utils\/perfFlags$/ }, () => ({ path: "perf", namespace: "calendar" }));
    build.onLoad({ filter: /.*/, namespace: "calendar" }, () => ({ contents: flagShim, loader: "js" }));
  },
};

async function main() {
  const entry = `import * as H from "./huangliDay.js";
import * as Y from "./yearAuspicious.js";
import * as TD from "./tongshuData.js";
import * as TS from "./tongshuSchools.js";
import * as DG from "./tongshu/donggong.js";
import * as QM from "./tongshu/qimenDieShu.js";
import * as SL from "./tongshu/sanyuanLiexiu.js";
import * as WT from "./tongshu/wutu.js";
import * as XK from "./tongshu/xuankong.js";
module.exports = { H, Y, TD, TS, DG, QM, SL, WT, XK };`;
  const bundle = await esbuild.build({
    stdin: { contents: entry, resolveDir: base, sourcefile: "original-calendar-engine.js", loader: "js" },
    bundle: true, write: false, platform: "node", format: "cjs", target: "node20",
    nodePaths: [path.resolve(__dirname, "../web/node_modules")], plugins: [plugin],
  });
  const outPath = path.join(base, "__calendar_oracle.cjs");
  const mod = new Module(outPath);
  mod.filename = outPath;
  mod.paths = module.paths;
  mod._compile(bundle.outputFiles[0].text, outPath);
  const { H, Y, TD, TS, DG, QM, SL, WT, XK } = mod.exports;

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

  const DATES = [[2026, 1, 1], [2026, 6, 21], [2000, 2, 29], [1999, 12, 31], [2043, 12, 21]];
  for (const [y, m, d] of DATES) {
    for (const hour of [0, 6, 12, 18, 23]) {
      add("buildHuangliDay", [y, m, d, hour], () => H.buildHuangliDay(y, m, d, hour));
    }
    add("crossCheckDay", [y, m, d], () => H.crossCheckDay(y, m, d));
  }

  // 年度吉凶榜（按年构建，结果较大，抽样两年）
  for (const year of [2026, 2000]) {
    add("buildYearAuspicious", [year], () => Y.buildYearAuspicious(year));
  }
  // 事件评分：用真实日课对象
  const daySample = H.buildHuangliDay(2026, 6, 21, 12);
  for (const cat of (TD.EVENT_CATEGORIES || []).slice(0, 6).map((c) => (typeof c === "string" ? c : c.key))) {
    add("scoreDayForEvent", [{ day: "2026-06-21", cat }], () => Y.scoreDayForEvent(daySample, cat));
  }
  for (const event of ["嫁娶", "开市", "动土", "安葬", "入宅", "祭祀"]) {
    add("yongshiVerdict", [{ day: "2026-06-21", event }], () => TD.yongshiVerdict(daySample, event));
  }

  // 通书诸法
  for (const [y, m, d] of DATES) {
    add("donggongDay", [{ y, m, d }], () => DG.donggongDay({ y, m, d }));
    add("qimenDieShuDay", [{ y, m, d }], () => QM.qimenDieShuDay({ y, m, d }));
    add("sanyuanLiexiuDay", [{ y, m, d }], () => SL.sanyuanLiexiuDay({ y, m, d }));
    add("wutuForDate", [{ y, m, d }], () => WT.wutuForDate({ y, m, d }));
    add("wutuMonth", [{ y, m, d }], () => WT.wutuMonth({ y, m, d }));
    add("xuankongDay", [{ y, m, d, mingYear: 1990 }], () => XK.xuankongDay({ y, m, d }, 1990));
    for (const hourZhi of ["子", "午", "酉"]) {
      add("xuankongForHour", [{ y, m, d, hourZhi, mingYear: 1990 }], () => XK.xuankongForHour({ y, m, d, hourZhi }, 1990));
    }
  }
  for (const monthZhi of ["子", "寅", "午", "酉"]) add("monthNumOfBuild", [monthZhi], () => DG.monthNumOfBuild(monthZhi));
  for (const dayGan of ["甲", "丙", "庚", "癸"]) for (const dayZhi of ["子", "午", "酉"]) {
    for (const hourZhi of ["子", "午"]) add("dieshuOf", [dayGan, dayZhi, hourZhi], () => QM.dieshuOf(dayGan, dayZhi, hourZhi));
  }
  for (const year of [2000, 2026]) add("sanyuanYearPoints", [year], () => SL.sanyuanYearPoints(year));
  for (let a = 1; a <= 9; a += 2) for (let b = 1; b <= 9; b += 2) {
    add("wuji", [a, b], () => XK.wuji(a, b));
    add("wujiRel", [a, b], () => XK.wujiRel(a, b));
  }
  add("getTongshuOptionsKey", [TS.DEFAULT_TONGSHU_SETTINGS], () => TS.getTongshuOptionsKey(TS.DEFAULT_TONGSHU_SETTINGS));
  for (const school of (TS.TONGSHU_SCHOOLS || []).map((s) => s.key)) {
    add("schoolNeeds", [school], () => TS.schoolNeeds(school));
  }

  const payload = {
    schema: 1,
    meta: {
      basis: "Windows astrostudyui/src/components/calendar untouched JS executed via esbuild; only utils/perfFlags shimmed (default true)",
      originalFiles: hashes,
      normalizedFiles: normalized,
      allowedDelta: "仅四处相对导入路径补 .js 后缀（fengshui/zeri、fengshuiData、huangliDay、perfFlags）",
      caseCount: cases.length,
      functions: Array.from(new Set(cases.map((c) => c.fn))).sort(),
    },
    cases,
  };
  const target = path.join(__dirname, "..", "web", "tests", "fixtures", "calendar-original-source-oracle.json");
  fs.writeFileSync(target, JSON.stringify(payload) + "\n", "utf8");
  console.log(`calendar oracle: ${cases.length} cases / ${payload.meta.functions.length} functions -> ${target} (${fs.statSync(target).size} bytes)`);
}

main().catch((e) => { console.error(e); process.exit(1); });
