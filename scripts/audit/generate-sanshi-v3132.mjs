#!/usr/bin/env node
// Generate synthetic time-basis cases by executing the checked-out upstream
// v3.13.2 JavaScript. This records the *front-end* local Taiyi algorithm; it
// is not a claim of equality with the upstream kintaiyi backend.
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import Module from "node:module";
import path from "node:path";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const esbuild = require("../../web/node_modules/esbuild");
const workspace = path.join(process.env.USERPROFILE, "Desktop", "Horosa", "Horosa-Web-App-comprehensively-improved-Windows", "local", "workspace", "Horosa-Web-55c75c5b088252fbd718afeffa6d5bcb59254a0c");
const sourceRoot = path.join(workspace, "astrostudyui", "src");
const repoRoot = execFileSync("git", ["rev-parse", "--show-toplevel"], { cwd: workspace, encoding: "utf8" }).trim();
const revision = execFileSync("git", ["rev-parse", "v3.13.2^{}"], { cwd: workspace, encoding: "utf8" }).trim();
if (revision !== "af88b0de95796e3b3024ca9f7709bd5312a96f7e") throw new Error(`Unexpected reference tag: ${revision}`);

const entry = `import buildLocalBaziResult from './utils/baziLunarLocal.js';
import { calcTaiyiPanFromKintaiyi } from './components/taiyi/core/TaiYiCore.js';
module.exports = { buildLocalBaziResult, calcTaiyiPanFromKintaiyi };`;
const build = await esbuild.build({
  stdin: { contents: entry, resolveDir: sourceRoot, sourcefile: "sanshi-v3132-oracle.js", loader: "js" },
  bundle: true, write: false, metafile: true, format: "cjs", platform: "node", target: "node20",
  nodePaths: [path.resolve("web/node_modules")],
});
// Every bundled source file from the reference project must be tracked and
// unchanged relative to the tag; dependency packages remain as installed.
const inputs = Object.keys(build.metafile.inputs).map(file => path.resolve(file));
const sources = inputs.filter(file => file.startsWith(`${sourceRoot}${path.sep}`) && !file.endsWith(`${path.sep}sanshi-v3132-oracle.js`));
if (!sources.some(file => file.endsWith(`${path.sep}utils${path.sep}baziLunarLocal.js`)) ||
    !sources.some(file => file.endsWith(`${path.sep}taiyi${path.sep}core${path.sep}TaiYiCore.js`))) {
  throw new Error("Expected source files missing from the bundle");
}
const relativeSources = sources.map(file => path.relative(repoRoot, file).replaceAll("\\", "/"));
const tracked = new Set(execFileSync("git", ["ls-files", "-z", "--", ...relativeSources], { cwd: repoRoot }).toString().split("\0").filter(Boolean));
const untracked = relativeSources.filter(file => !tracked.has(file));
if (untracked.length) throw new Error(`Untracked reference source in oracle bundle: ${untracked.join(", ")}`);
execFileSync("git", ["diff", "--exit-code", "v3.13.2", "--", ...relativeSources], { cwd: repoRoot, stdio: "pipe" });
const hashes = Object.fromEntries(relativeSources.map((file, i) => [file, createHash("sha256").update(readFileSync(sources[i])).digest("hex")]));

const modulePath = path.join(sourceRoot, "__sanshi_v3132_oracle__.cjs");
const mod = new Module(modulePath);
mod.filename = modulePath;
mod.paths = Module._nodeModulePaths(sourceRoot);
mod._compile(build.outputFiles[0].text, modulePath);
const { buildLocalBaziResult, calcTaiyiPanFromKintaiyi } = mod.exports;
const sites = [
  { date: "2026-05-27", time: "23:30:00", zone: "+08:00", lon: 113, lat: 23 },
  { date: "2026-05-27", time: "23:30:00", zone: "+08:00", lon: 90, lat: 23 },
  { date: "2026-11-03", time: "00:10:00", zone: "-05:00", lon: -74, lat: 40 },
  { date: "2026-03-20", time: "23:55:00", zone: "+05:30", lon: 80, lat: 13 },
];
const cases = [];
for (const site of sites) for (const after23NewDay of [0, 1]) for (const lateZiHourUseNextDay of [0, 1]) {
  const base = { ...site, gender: 1, after23NewDay, lateZiHourUseNextDay };
  const bazi = [0, 1].map(timeAlg => buildLocalBaziResult({ ...base, timeAlg }).bazi);
  for (const timeAlg of [0, 1]) for (const taiyiTimeBasis of ["direct", "trueSolar"]) {
    const taiyiBazi = bazi[taiyiTimeBasis === "trueSolar" ? 0 : 1];
    const lunar = taiyiBazi.nongli;
    const columns = taiyiBazi.fourColumns;
    const pillar = key => columns[key].ganzi || columns[key].ganZhi;
    const nongli = {
      year: lunar.yearGZByLunar || pillar("year"), yearJieqi: pillar("year"),
      monthGanZi: pillar("month"), dayGanZi: pillar("day"), time: pillar("time"),
      month: lunar.month, day: lunar.day, leap: Boolean(lunar.leap), monthInt: lunar.monthNum, dayInt: lunar.dayNum,
      jieqi: lunar.jieqi, jiedelta: lunar.jiedelta, birth: lunar.birth, bazi: taiyiBazi,
    };
    const [date, time] = taiyiTimeBasis === "trueSolar" ? lunar.birth.split(" ") : [site.date, site.time];
    const field = { value: { format: fmt => fmt === "YYYY-MM-DD" ? date : time } };
    const pan = calcTaiyiPanFromKintaiyi({ date: field, time: field }, nongli, { style: 3, tn: 0, sex: 1 });
    cases.push({
      input: { ...site, options: { timeAlg, taiyiTimeBasis, after23NewDay, lateZiHourUseNextDay } },
      qimen: { birth: bazi[timeAlg].nongli.birth, pillars: Object.fromEntries(["year", "month", "day", "time"].map(key => [key, bazi[timeAlg].fourColumns[key].ganzi])) },
      solarTime: bazi[0].nongli.birth,
      taiyi: { dateStr: pan.dateStr, timeStr: pan.timeStr, ganzhi: pan.ganzhi, accNum: pan.accNum, kook: pan.kook, palace16: pan.palace16 },
    });
  }
}
const output = { source: "v3.13.2 original JS local algorithms; synthetic input", revision, hashes, cases };
writeFileSync("web/tests/fixtures/sanshi-v3132-golden.json", JSON.stringify(output, null, 2) + "\n");
process.stdout.write(`Recorded ${cases.length} synthetic cases from ${sources.length} pinned source files.\n`);
