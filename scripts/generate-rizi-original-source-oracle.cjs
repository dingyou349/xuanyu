// Independently execute the untouched Windows 日子馆 modules
// (astrostudyui/src/components/calendar/riziEngine.js, riziSnapshot.js, huangliSnapshot.js)
// to freeze goldens for the port. Only `utils/perfFlags` is shimmed (flagEnabled -> true),
// exactly as scripts/generate-calendar-original-source-oracle.cjs does; the original
// baziLunarLocal / fengshui / zeri / huangli dependency chain is executed untouched.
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

const FILES = ["riziEngine.js", "riziSnapshot.js", "huangliSnapshot.js", "huangliDay.js",
  "yearAuspicious.js", "tongshuData.js"];
const hashes = {};
for (const f of FILES) {
  const raw = fs.readFileSync(path.join(base, f));
  hashes[f] = crypto.createHash("sha256").update(raw).digest("hex");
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
  const entry = `import * as R from "./riziEngine.js";
import * as RS from "./riziSnapshot.js";
import * as HS from "./huangliSnapshot.js";
import * as H from "./huangliDay.js";
module.exports = { R, RS, HS, H };`;
  const bundle = await esbuild.build({
    stdin: { contents: entry, resolveDir: base, sourcefile: "original-rizi-engine.js", loader: "js" },
    bundle: true, write: false, platform: "node", format: "cjs", target: "node20",
    nodePaths: [path.resolve(__dirname, "../web/node_modules")], plugins: [plugin],
    logLevel: "silent",
  });
  const outPath = path.join(base, "__rizi_oracle.cjs");
  const mod = new Module(outPath);
  mod.filename = outPath;
  mod.paths = module.paths;
  mod._compile(bundle.outputFiles[0].text, outPath);
  const { R, RS, HS, H } = mod.exports;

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

  // 当事人八字（与 RiziMain.baziOf 同参：date/time/gender + 全局日界两项）
  const BIRTHS = [
    { date: "1990-05-18", time: "23:30:00", gender: 1 },
    { date: "1988-11-28", time: "16:30:25", gender: 0 },
    { date: "1976-02-04", time: "04:01:00", gender: 1 },
    { date: "1965-08-15", time: "00:05:00", gender: 0 },
    { date: "2003-11-28", time: "12:00:00", gender: 1 },
    { date: "1954-06-30", time: "09:15:00", gender: 0 },
    { date: "1979-01-01", time: "22:59:59", gender: 1 },
    { date: "1999-12-31", time: "23:59:59", gender: 0 },
    { date: "2010-03-06", time: "18:45:00", gender: 1 },
    { date: "1949-10-01", time: "15:00:00", gender: 0 },
  ];
  const baziOf = (birth, opts = {}) => R.personBazi({
    date: birth.date, time: birth.time, gender: birth.gender,
    after23NewDay: opts.after23NewDay === undefined ? 1 : opts.after23NewDay,
    lateZiHourUseNextDay: opts.lateZiHourUseNextDay === undefined ? 1 : opts.lateZiHourUseNextDay,
  });
  const baziList = [];
  for (const birth of BIRTHS) {
    add("personBazi", [birth], () => baziOf(birth));
    baziList.push(baziOf(birth));
  }
  // 日界两档对 23:xx 生辰的影响必须冻结（原版 Q-318/T-306 修复点）
  add("personBazi", [{ ...BIRTHS[0], after23NewDay: 0, lateZiHourUseNextDay: 0 }],
    () => baziOf(BIRTHS[0], { after23NewDay: 0, lateZiHourUseNextDay: 0 }));
  add("personBazi", [{ ...BIRTHS[7], after23NewDay: 0, lateZiHourUseNextDay: 0 }],
    () => baziOf(BIRTHS[7], { after23NewDay: 0, lateZiHourUseNextDay: 0 }));

  // 合婚（年命冲/三合/六合/纳音生克）
  for (let i = 0; i < 4; i += 1) {
    for (let j = 0; j < 4; j += 1) {
      add("hehunPair", [i, j], () => R.hehunPair(baziList[i], baziList[j]));
    }
  }

  // 单日评分薄包装
  const DATES = ["2026-06-21", "2026-01-01", "1999-12-31", "2000-02-29", "2043-12-21"];
  for (const dateStr of DATES) {
    for (const idx of [0, 1, 2]) {
      for (const event of ["marriage", "start", "travel"]) {
        add("scoreDateForPersonExport", [dateStr, BIRTHS[idx], event],
          () => R.scoreDateForPersonExport(dateStr, baziList[idx], { event, gender: BIRTHS[idx].gender }));
      }
    }
  }

  // 个性化吉日榜（全年扫描；抽样年限与事项）
  const personSets = [
    [{ role: "self", name: "甲", gender: 1, bazi: baziList[0] }],
    [
      { role: "self", name: "甲", gender: 1, bazi: baziList[0] },
      { role: "spouse", name: "乙", gender: 0, bazi: baziList[1] },
    ],
    [
      { role: "self", name: "丙", gender: 0, bazi: baziList[3] },
      { role: "spouse", name: "丁", gender: 1, bazi: baziList[4] },
      { role: "family", name: "戊", gender: 1, bazi: baziList[6] },
    ],
    [], // 命主八字全部未取数时的通书基线（原版 validPersons 为空）
  ];
  const personalized = new Map();
  for (const year of [2026, 2000]) {
    for (const event of ["marriage", "start", "travel"]) {
      for (let s = 0; s < (year === 2026 ? 4 : 3); s += 1) {
        const params = { event, persons: personSets[s], year, topN: 5 };
        add("buildPersonalizedDates", [{ event, set: s, year }],
          () => R.buildPersonalizedDates(params));
        personalized.set(`${year}|${event}|${s}`, R.buildPersonalizedDates(params));
      }
    }
  }

  // 日子馆 AI 快照（含所选吉日完整日课段）
  const pick = (year, event, setIdx) => personalized.get(`${year}|${event}|${setIdx}`);
  for (const [year, event, setIdx, ymd] of [
    [2026, "marriage", 1, null], [2026, "start", 0, null], [2000, "travel", 2, null],
  ]) {
    const result = pick(year, event, setIdx);
    const sel = ymd || (result && result.list[0] ? result.list[0].ymd : "");
    add("buildRiziSnapshotText", [{ year, event, set: setIdx, selectedYmd: sel }],
      () => RS.buildRiziSnapshotText({
        event, year, persons: personSets[setIdx], result, selectedYmd: sel,
      }));
  }


  // 老黄历日课快照（日子馆详情与所选吉日段共用）
  for (const [y, m, d] of [[2026, 6, 21], [2026, 1, 1], [2000, 2, 29]]) {
    add("buildHuangliSnapshotByDate", [y, m, d], () => HS.buildHuangliSnapshotByDate(y, m, d));
  }

  // 原版行数/字段一致性锚点：吉日榜条目结构必须完整（评分/逐命主/通书理由）
  const sample = pick(2026, "marriage", 1);
  add("buildPersonalizedDatesShape", [{ year: 2026, event: "marriage", set: 1 }], () => ({
    keys: sample ? Object.keys(sample).sort() : null,
    rowKeys: sample && sample.list[0] ? Object.keys(sample.list[0]).sort() : null,
    personKeys: sample && sample.list[0] && sample.list[0].perPerson[0]
      ? Object.keys(sample.list[0].perPerson[0]).sort() : null,
    count: sample ? sample.count : null,
    label: sample ? sample.label : null,
  }));

  const payload = {
    schema: 1,
    meta: {
      basis: "Windows astrostudyui/src/components/calendar/{riziEngine,riziSnapshot,huangliSnapshot}.js untouched JS executed via esbuild; utils/perfFlags shimmed (default true)",
      originalFiles: hashes,
      shimmed: ["utils/perfFlags (flagEnabled -> true)"],
      caseCount: cases.length,
      functions: Array.from(new Set(cases.map((c) => c.fn))).sort(),
      sourceDay: H.buildHuangliDay(2026, 6, 21, 12) ? "huangliDay.js executed" : "unavailable",
    },
    cases,
  };
  const target = path.join(__dirname, "..", "web", "tests", "fixtures", "rizi-original-source-oracle.json");
  fs.writeFileSync(target, JSON.stringify(payload) + "\n", "utf8");
  console.log(`rizi oracle: ${cases.length} cases / ${payload.meta.functions.length} functions -> ${target} (${fs.statSync(target).size} bytes)`);
}

main().catch((e) => { console.error(e); process.exit(1); });
