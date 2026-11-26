// Independently execute the untouched Windows 铁板神数框架层
// (astrostudyui/src/utils/tiebanFrameworkLocal.js, zero-import pure frontend) to freeze goldens.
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
const sourceFile = path.join(workspace, "utils", "tiebanFrameworkLocal.js");

async function loadOriginal() {
  const bundle = await esbuild.build({
    entryPoints: [sourceFile], bundle: true, write: false,
    platform: "node", format: "cjs", target: "node20", logLevel: "silent",
    nodePaths: [path.resolve(__dirname, "../web/node_modules")],
  });
  const outPath = path.join(path.dirname(sourceFile), "__tieban_framework_oracle.cjs");
  const mod = new Module(outPath);
  mod.filename = outPath;
  mod.paths = module.paths;
  mod._compile(bundle.outputFiles[0].text, outPath);
  return mod.exports;
}

const json = (v) => (v === undefined ? null : JSON.parse(JSON.stringify(v)));

async function main() {
  const T = await loadOriginal();
  const sha = crypto.createHash("sha256").update(fs.readFileSync(sourceFile)).digest("hex");

  // 四柱样本：覆盖阳/阴年干、男/女、跨三元（birthYear）、四季时支
  const STEMS = ["甲", "乙", "丙", "丁", "戊", "己", "庚", "辛", "壬", "癸"];
  const BRANCHES = ["子", "丑", "寅", "卯", "辰", "巳", "午", "未", "申", "酉", "戌", "亥"];
  const pillars = [];
  for (let i = 0; i < 10; i += 1) {
    pillars.push({
      year: `${STEMS[i]}${BRANCHES[(i * 3) % 12]}`,
      month: `${STEMS[(i + 2) % 10]}${BRANCHES[(i * 5 + 1) % 12]}`,
      day: `${STEMS[(i + 5) % 10]}${BRANCHES[(i * 7 + 3) % 12]}`,
      hour: `${STEMS[(i + 1) % 10]}${BRANCHES[(i * 2 + 6) % 12]}`,
    });
  }
  // 八卦滚公开算例（原版头注释：基本卦 天地否 / 数序 4410 / 下元乙丑）
  pillars.push({ year: "乙丑", month: "己卯", day: "壬申", hour: "丁未" });

  const schools = ["south", "north"];
  const keSystems = Object.keys(T.TIEBAN_KE_SYSTEMS || { qing8: 1, shi12: 1 });
  const keValues = [1, 4, 8, 12];
  const genders = [1, 0];
  const birthYears = [1985, 1934, 2001];

  const cases = [];
  for (const fourPillars of pillars) {
    for (const school of schools) {
      for (const keSystem of keSystems.slice(0, 2)) {
        for (const ke of keValues) {
          const opts = { school, keSystem, ke, gender: genders[(ke + school.length) % 2], birthYear: birthYears[ke % 3] };
          const expected = T.buildTiebanFramework(fourPillars, opts);
          cases.push({ fourPillars, opts, expected: json(expected) });
        }
      }
    }
  }
  // 缺参边界（原版返回 null）
  for (const bad of [null, {}, { year: "甲子" }, { year: "甲子", month: "乙丑" }]) {
    cases.push({ fourPillars: bad, opts: {}, expected: json(T.buildTiebanFramework(bad, {})) });
  }
  // 刻位越界夹取
  for (const ke of [0, 9, 13, 99]) {
    const opts = { school: "south", keSystem: "qing8", ke };
    cases.push({
      fourPillars: pillars[0], opts,
      expected: json(T.buildTiebanFramework(pillars[0], opts)),
    });
  }

  const snapshots = [];
  for (const fourPillars of pillars.slice(0, 4)) {
    for (const school of schools) {
      for (const keSystem of keSystems.slice(0, 2)) {
        const opts = { school, keSystem, ke: 3, gender: 1, birthYear: 1985 };
        snapshots.push({
          fourPillars, opts,
          expected: T.buildTiebanFrameworkSnapshot(T.buildTiebanFramework(fourPillars, opts)),
        });
      }
    }
  }

  const payload = {
    schema: 1,
    meta: {
      basis: "Windows astrostudyui/src/utils/tiebanFrameworkLocal.js untouched, executed via esbuild (zero imports)",
      originalFiles: { "utils/tiebanFrameworkLocal.js": sha },
      caseCount: cases.length,
      snapshotCount: snapshots.length,
      notes: "秘传层（乾坤甲流度全表/斗宫12刻/太玄起数调整数）与存疑秘数原版即不实现，精确条文号由后端提供",
    },
    cases,
    snapshots,
  };

  const target = path.join(__dirname, "..", "web", "tests", "fixtures", "tieban-framework-oracle.json");
  fs.writeFileSync(target, JSON.stringify(payload) + "\n", "utf8");
  console.log(`tieban framework oracle: ${cases.length} cases + ${snapshots.length} snapshots -> ${target} (${fs.statSync(target).size} bytes)`);
}

main().catch((e) => { console.error(e); process.exit(1); });
