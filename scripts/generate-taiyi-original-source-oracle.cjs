// Independently execute the untouched Windows 太乙 core
// (astrostudyui/src/components/taiyi/core/*.js) to freeze goldens.
// Only the `utils/dateStrSafe` import path is remapped (file copied verbatim into the mobile tree).
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const Module = require("module");
const esbuild = require("../web/node_modules/esbuild");
const { Solar } = require("../web/node_modules/lunar-javascript");

const workspace = path.join(
  process.env.USERPROFILE, "Desktop", "Horosa",
  "Horosa-Web-App-comprehensively-improved-Windows", "local", "workspace",
  "Horosa-Web-55c75c5b088252fbd718afeffa6d5bcb59254a0c", "astrostudyui", "src",
);
const coreDir = path.join(workspace, "components", "taiyi", "core");

const FILES = [
  "TaiYiCore.js", "taiyiDuanfa.js", "taiyiGeju.js", "taiyiNayin.js", "taiyiSchool.js", "taiyiShuli.js",
];
const hashes = {};
for (const f of FILES) {
  hashes[f] = crypto.createHash("sha256").update(fs.readFileSync(path.join(coreDir, f))).digest("hex");
}
hashes["dateStrSafe.js"] = crypto.createHash("sha256")
  .update(fs.readFileSync(path.join(workspace, "utils", "dateStrSafe.js"))).digest("hex");
const normalizedHashes = { ...hashes };
normalizedHashes["taiyiSchool.js"] = crypto.createHash("sha256")
  .update(fs.readFileSync(path.join(coreDir, "taiyiSchool.js"), "utf8")
    .replace("'../../../utils/dateStrSafe'", "'./dateStrSafe.js'")).digest("hex");

// 原版 taiyiSchool.js 只多一个 `utils/dateStrSafe` 依赖：这里直接解析到原版文件，
// 不做任何重写（移动端副本把该 import 路径改为本地同名文件，内容逐字一致）。
const plugin = {
  name: "taiyi-date-shim",
  setup(build) {
    build.onResolve({ filter: /dateStrSafe$/ }, () => ({ path: path.join(workspace, "utils", "dateStrSafe.js") }));
  },
};

function fakeField(date, time) {
  return {
    value: {
      format(fmt) {
        if (fmt === "YYYY-MM-DD") return date;
        if (fmt === "HH:mm:ss") return time;
        return `${date} ${time}`;
      },
    },
  };
}

function buildNongli(date, time) {
  const [y, m, d] = date.split("-").map(Number);
  const [hh, mm, ss] = time.split(":").map(Number);
  const lunar = Solar.fromYmdHms(y, m, d, hh || 0, mm || 0, ss || 0).getLunar();
  const prev = lunar.getPrevJieQi ? lunar.getPrevJieQi(false) : lunar.getPrevJie();
  const prevSolar = prev && prev.getSolar ? prev.getSolar() : null;
  const solar = Solar.fromYmdHms(y, m, d, hh || 0, mm || 0, ss || 0);
  const dayDiff = prevSolar && solar.subtract ? solar.subtract(prevSolar) : 0;
  return {
    year: lunar.getYearInGanZhi(),
    yearJieqi: lunar.getYearInGanZhiByLiChun ? lunar.getYearInGanZhiByLiChun() : lunar.getYearInGanZhi(),
    monthGanZi: lunar.getMonthInGanZhi(),
    dayGanZi: lunar.getDayInGanZhi(),
    time: lunar.getTimeInGanZhi(),
    minute: "",
    monthInt: Math.abs(lunar.getMonth()),
    dayInt: lunar.getDay(),
    jieqi: prev && prev.getName ? prev.getName() : "",
    jiedelta: prev && prev.getName ? `${prev.getName()}后第${Math.max(1, dayDiff + 1)}天` : "",
  };
}

async function main() {
  const entry = `import * as Core from "./TaiYiCore.js";
import * as School from "./taiyiSchool.js";
import * as Duanfa from "./taiyiDuanfa.js";
import * as Shuli from "./taiyiShuli.js";
import * as Geju from "./taiyiGeju.js";
import * as Nayin from "./taiyiNayin.js";
module.exports = { Core, School, Duanfa, Shuli, Geju, Nayin };`;

  const bundle = await esbuild.build({
    stdin: { contents: entry, resolveDir: coreDir, sourcefile: "original-taiyi-core.js", loader: "js" },
    bundle: true, write: false, platform: "node", format: "cjs", target: "node20",
    nodePaths: [path.resolve(__dirname, "../web/node_modules")], plugins: [plugin],
  });
  const outPath = path.join(coreDir, "__taiyi_oracle.cjs");
  const mod = new Module(outPath);
  mod.filename = outPath;
  mod.paths = module.paths;
  mod._compile(bundle.outputFiles[0].text, outPath);
  const { Core, School, Duanfa, Shuli, Geju, Nayin } = mod.exports;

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

  const DATES = [
    ["2026-10-17", "12:00:00"],
    ["2000-01-01", "00:00:00"],
    ["1990-05-18", "16:30:25"],
    ["1984-02-02", "23:30:00"],
  ];

  for (const [date, time] of DATES) {
    const nongli = buildNongli(date, time);
    const fields = { date: fakeField(date, time), time: fakeField(date, time) };
    for (const style of [0, 1, 2, 3, 4]) {
      for (const tn of [0, 1, 2, 3]) {
        add("calcTaiyiPan", [{ date, time, style, tn, nongli }], () =>
          Core.calcTaiyiPanFromKintaiyi(fields, nongli, { style, tn }));
      }
    }
    for (const sex of [0, 1]) {
      add("calcTaiyiPan", [{ date, time, style: 5, sex, nongli }], () =>
        Core.calcTaiyiPanFromKintaiyi(fields, nongli, { style: 5, sex }));
    }
    // 命法 + 流派六轴
    const lifePan = (() => {
      try { return Core.calcTaiyiPanFromKintaiyi(fields, nongli, { style: 5, sex: 1 }); } catch { return null; }
    })();
    if (lifePan) {
      const rebuild = { date, time, sex: 1, nongli };
      for (const school of [School.DEFAULT_TAIYI_SCHOOL,
        { jishen: "alt", wenchang: "alt", keJianChen: "alt", sanji: "alt", youshen: "alt", shijiCoord: "alt" }]) {
        add("applyTaiyiSchool", [{ ...rebuild, school }], () => School.applyTaiyiSchool(lifePan, school));
      }
      add("buildPalaceMarks", [rebuild], () => Core.buildPalaceMarks(lifePan));
      add("buildTaiyiSnapshotLines", [rebuild], () => Core.buildTaiyiSnapshotLines(lifePan));
      for (const fn of ["computeSanyuan", "computeTaisuiAlias", "computeShenSuan", "computeFenye",
        "activeDoorJixiong", "computeEhui", "computeLimitYun", "computeShiJing", "computeWuziyuan",
        "computeHeShen"]) {
        add(fn, [rebuild], () => Duanfa[fn](lifePan));
      }
      add("computeTaiyiShuli", [rebuild], () => Shuli.computeTaiyiShuli(lifePan));
      add("computeGeju", [rebuild], () => Geju.computeGeju(lifePan));
      add("computeTaiyiNayin", [rebuild], () => Nayin.computeTaiyiNayin(lifePan));
      add("computeVictory", [rebuild], () => Duanfa.computeVictory(lifePan, Geju.computeGeju(lifePan)));
    }
  }

  // 立成表反解：阴阳遁 × 72 局
  for (const yinYang of ["阳", "阴"]) {
    for (let kook = 1; kook <= 72; kook++) {
      add("findCal", [yinYang, kook], () => Core.findCal(yinYang, kook));
    }
  }
  // 年系派生
  for (const year of [-704, -1, 1, 1984, 2000, 2026, 2043]) {
    add("getWufu", [year], () => Core.getWufu(year));
    add("getBigYo", [year], () => Core.getBigYo(year));
    add("getSmallYo", [year], () => Core.getSmallYo(year));
  }
  for (const value of [0, 1, 2, 3, 4, 5, 99]) {
    add("getTaiyiStyleLabel", [value], () => Core.getTaiyiStyleLabel(value));
    add("getTaiyiAccumLabel", [value], () => Core.getTaiyiAccumLabel(value));
    add("getTaiyiMethodSource", [value], () => Core.getTaiyiMethodSource(value));
  }

  const payload = {
    schema: 1,
    meta: {
      basis: "Windows astrostudyui/src/components/taiyi/core untouched JS executed via esbuild; only dateStrSafe import remapped",
      originalFiles: hashes,
      normalizedFiles: normalizedHashes,
      allowedDelta: "仅 taiyiSchool.js 的 dateStrSafe 导入路径改写为本地同名文件",
      caseCount: cases.length,
      functions: Array.from(new Set(cases.map((c) => c.fn))).sort(),
      nongliPolicy: "lunar-javascript 1.7.7 civil clock time (same library/version as original PC)",
    },
    cases,
  };
  const target = path.join(__dirname, "..", "web", "tests", "fixtures", "taiyi-original-source-oracle.json");
  fs.writeFileSync(target, JSON.stringify(payload) + "\n", "utf8");
  console.log(`taiyi oracle: ${cases.length} cases / ${payload.meta.functions.length} functions -> ${target} (${fs.statSync(target).size} bytes)`);
}

main().catch((e) => { console.error(e); process.exit(1); });
