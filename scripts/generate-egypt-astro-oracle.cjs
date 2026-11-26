// 埃及占星（本命「埃及」页）剩余页签：vendored 文件生成 + 原版金标冻结。
//
// 原版链路（星阙 Windows astrostudyui）：
//   components/astro/AstroEgypt.js（13 个 TabPane）← divination/data/egyptianData.js
//   + divination/data/egyptianSchools.js + divination/data/egyptianGods.js
//   + divination/data/egyptianParans.js + divination/data/egyptianDecanImages.js
//
// 本脚本：
//   ① 把埃及页依赖的四个原版数据/算法模块按「正文逐字 + 仅声明变更（import 路径）」复制到
//      web/src/renderers/astroEgypt/；egyptianGods.js 与 fixedStars.js 已在既有批次逐字随包
//      （web/src/platform/zeri/egyptianGods.js、web/src/platform/election/fixedStars.js），
//      本批不重复 vendored，只改写 import 指向既有随包路径。
//   ② 用 esbuild 直接执行**未改动的原版模块**冻结金标
//      （36 旬表/两套主星制/两套锚定/三套名录、36 旬像与护符、民用历结构、星钟两法全网格、
//       希腊字母数值表、数字占、众神星座（两版 366 日）、占星地理、共升星（斜升法实算）、
//       流派七轴归一化与派生视图——跨经纬度/年代/容许度与边界值）。
//   ③ 落盘 fixture：web/tests/fixtures/astro-egypt-original-source-oracle.json。
//
// 运行：node scripts/generate-egypt-astro-oracle.cjs
const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");
const Module = require("node:module");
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
const OUT = path.join(repoRoot, "web", "src", "renderers", "astroEgypt");
const FIXTURE = path.join(repoRoot, "web", "tests", "fixtures", "astro-egypt-original-source-oracle.json");
const TEST_FILE = "web/tests/astro-egypt-vendored-sha256.test.tsx";
const FIXTURE_NAME = "astro-egypt-original-source-oracle.json";

const sha256 = (buf) => crypto.createHash("sha256").update(buf).digest("hex");
const eol = (s) => String(s).replace(/\r?\n/g, "\r\n");
const BODY_MARK = "// ── vendored-body-begin ──\r\n";
const readOriginal = (rel) => fs.readFileSync(path.join(SRC, rel.split("/").join(path.sep)));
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
    const from = eol(op.from);
    const to = eol(op.to);
    const n = occurrences(out, from);
    if (n !== op.count) {
      throw new Error(`${label} op#${i} 期望 ${op.count} 处 ${JSON.stringify(from)}，实得 ${n}`);
    }
    out = out.split(from).join(to);
  });
  return out;
}

const SPEC_RE = /(from\s+|import\s+|require\()'([^']+)'/g;
/** 逐条计算 import 说明符改写 op（targets 按 basename 显式登记目标路径）。 */
function specOps(text, targets) {
  const ops = [];
  const seen = new Map();
  let m = SPEC_RE.exec(text);
  while (m) {
    const spec = m[2];
    const base = spec.slice(spec.lastIndexOf("/") + 1);
    if (!Object.prototype.hasOwnProperty.call(targets, base)) { m = SPEC_RE.exec(text); continue; }
    const target = targets[base];
    const from = "'" + spec + "'";
    if (from !== "'" + target + "'") {
      if (seen.has(from)) { seen.get(from).count += 1; } else {
        const op = { op: "sub", from, to: "'" + target + "'", count: 1 };
        seen.set(from, op);
        ops.push(op);
      }
    }
    m = SPEC_RE.exec(text);
  }
  return ops;
}

function headerFor(entry, originalSha, ops) {
  return eol([
    "/* [vendored-egypt] 星阙原版逐字移植（Windows Horosa-Web）",
    ` * 原版路径: ${entry.source}`,
    ` * 原版 sha256: ${originalSha}`,
    ` * 归一化 ${ops.length} 处声明变更（import 路径），逐条见`,
    ` *   web/tests/fixtures/${FIXTURE_NAME}（meta.files["${entry.name}"].normalizations）`,
    ` * 正文与原版逐字一致；还原校验: ${TEST_FILE}`,
    " */",
  ].join("\n"));
}

const EGYPT_TARGETS = {
  egyptianData: "./egyptianData.js",
  egyptianGods: "../../platform/zeri/egyptianGods.js",
  fixedStars: "../../platform/election/fixedStars.js",
  safeStorage: "../astroClassical/safeStorage.js",
};

function vendorFiles(layout) {
  fs.mkdirSync(OUT, { recursive: true });
  const filesMeta = {};
  layout.forEach((entry) => {
    const bytes = readOriginal(entry.source);
    const originalSha = sha256(bytes);
    const raw = bytes.toString("utf8");
    const ops = specOps(raw, EGYPT_TARGETS);
    const body = applyOps(raw, ops, entry.name);
    const text = headerFor(entry, originalSha, ops) + BODY_MARK + body;
    fs.writeFileSync(path.join(OUT, entry.name), Buffer.from(text, "utf8"));
    const storedOps = ops.map((op) => ({ op: op.op, from: eol(op.from), to: eol(op.to), count: op.count }));
    filesMeta[entry.name] = {
      source: entry.source, kind: "js", originalSha256: originalSha,
      vendoredSha256: sha256(Buffer.from(text, "utf8")), normalizations: storedOps,
    };
    // 自检：逆向回放后必须与原版逐字节一致。
    let undone = text.slice(text.indexOf(BODY_MARK) + BODY_MARK.length);
    for (let i = ops.length - 1; i >= 0; i -= 1) undone = undone.split(eol(ops[i].to)).join(eol(ops[i].from));
    if (sha256(Buffer.from(undone, "utf8")) !== originalSha) {
      throw new Error(`${entry.name} 逆向回放 sha256 与原版不一致（归一化声明不完整）`);
    }
    if (/require\('(\.[^']+)'\)/.test(body)) throw new Error(`${entry.name} 残留相对 require`);
  });
  return filesMeta;
}

async function loadOriginal({ entry, outFile }) {
  const bundle = await esbuild.build({
    stdin: { contents: entry, resolveDir: SRC, sourcefile: "original-oracle-entry.js", loader: "js" },
    bundle: true, write: false, platform: "node", format: "cjs", target: "node20",
    nodePaths: [path.resolve(repoRoot, "web", "node_modules")],
    logLevel: "silent",
  });
  const outPath = path.join(SRC, outFile);
  const mod = new Module(outPath);
  mod.filename = outPath;
  mod.paths = module.paths;
  mod._compile(bundle.outputFiles[0].text, outPath);
  return mod.exports;
}

const jsonify = (v) => (v === undefined ? null : JSON.parse(JSON.stringify(v)));
function collector() {
  const cases = [];
  const add = (mod, fn, args, invoke) => {
    let expected;
    try { expected = jsonify(invoke()); } catch (error) {
      expected = { __error: String((error && error.message) || error) };
    }
    cases.push({ module: mod, fn, args: jsonify(args), expected });
  };
  return { cases, add };
}

async function main() {
  const files = vendorFiles([
    { source: "divination/data/egyptianData.js", name: "egyptianData.js" },
    { source: "divination/data/egyptianDecanImages.js", name: "egyptianDecanImages.js" },
    { source: "divination/data/egyptianParans.js", name: "egyptianParans.js" },
    { source: "divination/data/egyptianSchools.js", name: "egyptianSchools.js" },
  ]);

  const E = await loadOriginal({
    entry: `
import * as Data from "./divination/data/egyptianData.js";
import * as Schools from "./divination/data/egyptianSchools.js";
import * as Gods from "./divination/data/egyptianGods.js";
import * as Parans from "./divination/data/egyptianParans.js";
import * as DecanImages from "./divination/data/egyptianDecanImages.js";
module.exports = { Data, Schools, Gods, Parans, DecanImages };
`,
    outFile: "__egypt_oracle.cjs",
  });

  const { cases, add } = collector();
  const D = E.Data, S = E.Schools, G = E.Gods, P = E.Parans, DI = E.DecanImages;

  // ── 36 旬表：两套主星制 × 两套锚定 × 三套名录（全表）──
  ["chaldean", "triplicity"].forEach((sys) => ["greek", "ancient"].forEach((anchor) => {
    ["egypt", "coptic", "hermes"].forEach((naming) => {
      add("schools", "deriveEgyptView.decans", [sys, anchor, naming], () => {
        const v = S.deriveEgyptView({ chart: {} }, { decanRuler: sys, decanAnchor: anchor, decanNaming: naming });
        return v.decans.map((d) => ({
          greek: d.greek, ancient: d.ancient, number: d.number, signId: d.signId, decanInSign: d.decanInSign,
          range: d.range, ruler: d.ruler, primaryName: d.primaryName, altNames: d.altNames,
          tarotSuit: d.tarotSuit, tarotPip: d.tarotPip, tarotTitle: d.tarotTitle, tarotMeaning: d.tarotMeaning,
          star: d.star,
        }));
      });
    });
  }));
  add("data", "decanRulerAt", [D.EGYPT_DECANS], () => D.EGYPT_DECANS.map((d) => ({
    g: d.greek, chaldean: D.decanRulerAt(d, "chaldean"), triplicity: D.decanRulerAt(d, "triplicity"),
  })));
  add("data", "decanNumberAt", [D.EGYPT_DECANS], () => D.EGYPT_DECANS.map((d) => ({
    g: d.greek, greek: D.decanNumberAt(d, "greek"), ancient: D.decanNumberAt(d, "ancient"),
  })));
  add("data", "faceRulerAt", [Array.from({ length: 360 }, (_, i) => i)], () => Array.from({ length: 360 }, (_, i) => D.faceRulerAt(i)));
  add("data", "triplicityDecanRuler", [[[0, 11], [1, 3]]], () => {
    const out = [];
    for (let si = 0; si < 12; si += 1) for (let di = 1; di <= 3; di += 1) out.push(D.triplicityDecanRuler(si, di));
    return out;
  });
  add("data", "const", ["EGYPT_DECAN_RULER_SYSTEMS"], () => D.EGYPT_DECAN_RULER_SYSTEMS);
  add("data", "const", ["EGYPT_DECAN_ANCHORS"], () => D.EGYPT_DECAN_ANCHORS);
  const tarotKeys = ["wands", "cups", "swords", "coins"];
  add("data", "const", ["TAROT_SUIT_CN/ELEMENT"], () => ({
    cn: tarotKeys.map((k) => D.TAROT_SUIT_CN[k]),
    element: tarotKeys.map((k) => D.TAROT_SUIT_ELEMENT[k]),
  }));

  // ── E6 护符 / E9 星名 / E8 吉凶日 / E3 占星地理 静态表 ──
  add("data", "talismanByDecan", [D.EGYPT_DECANS.map((d) => d.greek)], () => D.EGYPT_DECANS.map((d) => D.talismanByDecan(d.greek)));
  add("data", "decanBodyPart", [D.EGYPT_DECANS.map((d) => [d.signId, d.decanInSign])], () => D.EGYPT_DECANS.map((d) => D.decanBodyPart(d.signId, d.decanInSign)));
  add("data", "const", ["ZODIAC_MELOTHESIA"], () => D.ZODIAC_MELOTHESIA);
  add("data", "const", ["HERMES_TALISMAN"], () => D.HERMES_TALISMAN);
  add("data", "const", ["EGYPT_PLANET_NAMES"], () => D.EGYPT_PLANET_NAMES);
  add("data", "const", ["EGYPT_STAR_NAMES"], () => D.EGYPT_STAR_NAMES);
  add("data", "const", ["HEMEROLOGY_PARTS"], () => D.HEMEROLOGY_PARTS);
  add("data", "const", ["HEMEROLOGY_MARKS"], () => D.HEMEROLOGY_MARKS);
  add("data", "const", ["HEMEROLOGY_NOTE"], () => D.HEMEROLOGY_NOTE);
  add("data", "const", ["EGYPT_EPAGOMENAL"], () => D.EGYPT_EPAGOMENAL);
  add("data", "const", ["CHOROGRAPHY_QUARTERS"], () => D.CHOROGRAPHY_QUARTERS);
  add("data", "const", ["CHOROGRAPHY_REGIONS"], () => D.CHOROGRAPHY_REGIONS);
  add("decanImages", "const", ["DECAN_IMAGES"], () => DI.DECAN_IMAGES);
  add("decanImages", "const", ["DECAN_IMAGE_NOTE"], () => DI.DECAN_IMAGE_NOTE);
  add("decanImages", "const", ["EXTRA_ZODIAC_FIGURES"], () => DI.EXTRA_ZODIAC_FIGURES);
  add("decanImages", "const", ["EXTRA_ZODIAC_NOTE"], () => DI.EXTRA_ZODIAC_NOTE);

  // ── E2 民用历结构 / 星钟两法全网格 ──
  add("data", "egyptCivilMonths", [], () => D.egyptCivilMonths());
  add("data", "civilDayOfYear", [[[0, 1, 1], [2, 4, 30], [1, 2, 15]]], () => [[0, 1, 1], [2, 4, 30], [1, 2, 15]].map(([s, m, d]) => D.civilDayOfYear(s, m, d)));
  add("data", "civilEpagomenalDayOfYear", [[1, 5]], () => [1, 5].map((x) => D.civilEpagomenalDayOfYear(x)));
  add("data", "const", ["EGYPT_CIVIL_SEASONS"], () => D.EGYPT_CIVIL_SEASONS);
  add("data", "const", ["EGYPT_CALENDAR_ANCHORS.labels"], () => Object.fromEntries(
    Object.entries(D.EGYPT_CALENDAR_ANCHORS).map(([k, v]) => [k, { label: v.label, note: v.note, jd: v.jd }])));
  add("data", "const", ["EGYPT_STAR_CLOCKS.labels"], () => Object.fromEntries(
    Object.entries(D.EGYPT_STAR_CLOCKS).map(([k, v]) => [k, { label: v.label, column: v.column, note: v.note }])));
  ["diagonal", "transit"].forEach((clock) => {
    add("data", "starClockStar", [clock], () => {
      const out = [];
      for (let c = 1; c <= 36; c += 1) for (let h = 1; h <= 12; h += 1) out.push(D.starClockStar(clock, c, h));
      return out;
    });
  });

  // ── E7 数字占（含字母全表）──
  add("data", "const", ["GREEK_ISOPSEPHY"], () => D.GREEK_ISOPSEPHY);
  [["", 1], ["αλεξανδρος", 7], ["αβςϟϡ", 7], ["ΩΜΕΓΑ", 3]].forEach(([name, day]) => {
    add("data", "isopsephy/pythmen", [name, day], () => {
      const n = D.isopsephy(name);
      return { n, root: D.pythmen(n + day) };
    });
  });
  [29, 30].forEach((mod) => [0, 1, 14, 15, 28, 29, 30].forEach((n) => {
    add("data", "petosiris", [n, 5, mod], () => ({ r: D.petosirisRemainder(n, 5, mod), v: D.petosirisVerdict(D.petosirisRemainder(n, 5, mod), mod) }));
  }));

  // ── E11 众神星座（两版；含缺口日与段界）──
  ["seamless", "variant"].forEach((edition) => {
    add("gods", "ranges", [edition], () => G.egyptianGodRanges(edition));
    add("gods", "year", [edition], () => {
      const out = [];
      for (let m = 1; m <= 12; m += 1) {
        const last = [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][m - 1];
        for (let d = 1; d <= last; d += 1) out.push(G.egyptianGodSign(m, d, edition));
      }
      return out;
    });
    add("gods", "segmentText", [edition], () => G.EGYPT_GODS.map((g) => ({ key: g.key, text: G.egyptianGodSegmentText(g.key, edition) })));
  });
  add("gods", "invalid", [[[0, 5], [13, 1], [1, 0], [1, 32], ["x", 1]]], () => [[0, 5], [13, 1], [1, 0], [1, 32], ["x", 1]].map(([m, d]) => G.egyptianGodSign(m, d, "seamless")));
  add("gods", "const", ["EGYPT_GODS"], () => G.EGYPT_GODS);
  add("gods", "const", ["EGYPT_GODS_DISCLAIMER"], () => G.EGYPT_GODS_DISCLAIMER);

  // ── 流派七轴：归一化 / 默认判定 / 差异标 / 随盘键 ──
  const SCHOOL_SAMPLES = [
    null, {}, { decanRuler: "triplicity", decanAnchor: "ancient", decanNaming: "hermes", starClock: "transit", calendarAnchor: "philip", petosirisMod: 30, godEdition: "variant" },
    { petosirisMod: "30" }, { petosirisMod: "31" }, { decanRuler: "nope" }, { godEdition: null },
  ];
  SCHOOL_SAMPLES.forEach((sample, i) => {
    add("schools", "normalizeEgyptSchool#" + i, [sample], () => S.normalizeEgyptSchool(sample));
    add("schools", "isDefault#" + i, [sample], () => S.isDefaultEgyptSchool(sample));
    add("schools", "diff#" + i, [sample], () => S.egyptSchoolDiff(sample));
    add("schools", "recordValues#" + i, [sample], () => S.egyptSchoolToRecordValues(sample));
  });
  const FIELD_SAMPLES = [
    null,
    { egypt_decanRuler: { value: "triplicity" }, egypt_petosirisMod: { value: 30 } },
    { egypt_decanNaming: { value: "" } },
  ];
  FIELD_SAMPLES.forEach((fields, i) => {
    add("schools", "schoolFromFields#" + i, [fields], () => S.egyptSchoolFromFields(fields));
  });
  add("schools", "const", ["EGYPT_SCHOOL_AXES"], () => S.EGYPT_SCHOOL_AXES);
  add("schools", "const", ["EGYPT_SCHOOL_DEFAULT"], () => S.EGYPT_SCHOOL_DEFAULT);
  add("schools", "const", ["EGYPT_DECAN_NAMINGS"], () => S.EGYPT_DECAN_NAMINGS);
  add("schools", "const", ["EGYPT_PETOSIRIS_MODS"], () => S.EGYPT_PETOSIRIS_MODS);

  // ── 派生视图（本盘各点落旬 / 上升旬详情 / 民用历 / 众神）──
  const CHART_A = { chart: {
    objects: [
      { id: "Sun", lon: 15 }, { id: "Moon", lon: 90 }, { id: "Mercury", lon: 20.5 },
      { id: "Venus", lon: 200 }, { id: "Mars", lon: 359 }, { id: "Jupiter", lon: 123 },
      { id: "Saturn", lon: 300 }, { id: "Zzz", lon: 1 },
    ],
    angles: [{ id: "Asc", lon: 99 }, { id: "MC", lon: 269 }],
    date: { jd: 2451544.5, utcoffset: { value: 8 } },
  } };
  const CHART_B = { chart: { objects: [{ id: "Sun", lon: 250 }], angles: [{ id: "Asc", lon: 5 }] }, dateText: "1990-06-15" };
  const CHART_C = { chart: { objects: [{ id: "Moon", lon: 100 }], angles: [], date: { date: { jdn: 2451545 } } } };
  const CHART_EMPTY = { chart: {} };
  const projectView = (v) => ({
    isDefault: v.isDefault, diff: v.diff, namingField: v.namingField,
    points: v.points.map((p) => ({ id: p.id, lon: p.lon, decan: p.decan && p.decan.greek })),
    ascDecan: v.ascDecan && { greek: v.ascDecan.greek, number: v.ascDecan.number, ancient: v.ascDecan.ancient, star: v.ascDecan.star, primaryName: v.ascDecan.primaryName, ruler: v.ascDecan.ruler },
    ascTalisman: v.ascTalisman,
    anchor: v.anchor, birth: v.birth,
    civil: v.civil, sothic: v.sothic,
    sirius: v.sirius, god: v.god, godKey: v.godKey,
    starClockKey: v.starClock && v.starClock.key, petosirisMod: v.petosirisMod,
  });
  [["A", CHART_A], ["B", CHART_B], ["C", CHART_C], ["empty", CHART_EMPTY]].forEach(([label, chart]) => {
    [["default", null], ["axes", { decanRuler: "triplicity", decanAnchor: "ancient", decanNaming: "coptic", starClock: "transit", calendarAnchor: "nabonassar", petosirisMod: 30, godEdition: "variant" }]]
      .forEach(([sLabel, school]) => {
        add("schools", `deriveEgyptView#${label}#${sLabel}`, [chart, school], () => projectView(S.deriveEgyptView(chart, school)));
      });
  });

  // ── E12 共升星（斜升法实算）──
  add("parans", "const", ["STAR_CATALOG_EPOCH"], () => P.STAR_CATALOG_EPOCH);
  add("parans", "obliquity", [[1995, 1900, 2000, 2026, 2100]], () => [1995, 1900, 2000, 2026, 2100].map((y) => P.obliquity(y)));
  add("parans", "angDiff", [[[10, 350], [350, 10], [180, 0], [0, 180], [90, 90]]], () => [[10, 350], [350, 10], [180, 0], [0, 180], [90, 90]].map(([a, b]) => P.angDiff(a, b)));
  add("parans", "eclLatFrom", [[[56.17, 40.95, 23.44], [0, 0, 23.44], [203.85, -11.15, 23.44], [90, 30, 23.44]]], () => [[56.17, 40.95, 23.44], [0, 0, 23.44], [203.85, -11.15, 23.44], [90, 30, 23.44]].map(([lon, dec, eps]) => P.eclLatFrom(lon, dec, eps)));
  add("parans", "eclToEq", [[[0, 0, 23.44], [90, 0, 23.44], [15, 1.5, 23.44], [180, -2, 23.44]]], () => [[0, 0, 23.44], [90, 0, 23.44], [15, 1.5, 23.44], [180, -2, 23.44]].map(([lon, lat, eps]) => P.eclToEq(lon, lat, eps)));
  add("parans", "obliqueAscension", [[[15, 10, 39.9], [180, -20, 39.9], [0, 0, 0], [100, 60, 70]]], () => [[15, 10, 39.9], [180, -20, 39.9], [0, 0, 0], [100, 60, 70]].map(([ra, dec, lat]) => P.obliqueAscension(ra, dec, lat)));
  const STARS_FOR_FRAMES = [
    { name_cn: "大陵五", name_en: "Algol", magnitude: 2.1, isRoyal: false, lon_1995: 56.17, declination: 40.95 },
    { name_cn: "角宿一", name_en: "Spica", magnitude: 1.0, isRoyal: false, lon_1995: 203.85, declination: -11.15 },
    { name_cn: "心宿二", name_en: "Antares", magnitude: 1.0, isRoyal: true, lon_1995: 249.77, declination: -26.43 },
  ];
  STARS_FOR_FRAMES.forEach((star, i) => [1995, 2000, 1900].forEach((year) => [31.2, 51.5, -33.9].forEach((lat) => {
    add("parans", `starFrames#${i}#${year}#${lat}`, [star, year, lat], () => {
      const f = P.starFrames(star, year, lat);
      return { name_en: f.name_en, lon: f.lon, beta: f.beta, betaClamped: f.betaClamped, ra: f.ra, dec: f.dec, ad: f.ad, oa: f.oa, od: f.od, circumpolar: f.circumpolar, neverRises: f.neverRises };
    });
  })));
  const PARAN_CASES = [
    [99, 31.2, 1990, 1.5], [15, 51.5, 2000, 1], [200, -33.9, 2020, 2], [270, 60, 1850, 3],
    [0, 0, 1000, 0.5], [100, 89.9, 2000, 3], [0, -60, 1990, 1.5], [123.456, 39.9, 2026, 0.75],
    // 面板测试盘（lat 31.2 / year 1990）逐点冻结：容许度 1.5 与 0.5 两档。
    [15, 31.2, 1990, 1.5], [90, 31.2, 1990, 1.5], [269, 31.2, 1990, 1.5], [359, 31.2, 1990, 1.5],
    [15, 31.2, 1990, 0.5], [90, 31.2, 1990, 0.5], [99, 31.2, 1990, 0.5], [269, 31.2, 1990, 0.5], [359, 31.2, 1990, 0.5],
  ];
  PARAN_CASES.forEach(([lon, lat, year, orb]) => {
    add("parans", "paransForDegree", [lon, lat, year, orb], () => P.paransForDegree(lon, lat, year, orb).map((h) => ({
      star: h.star.name_en, kind: h.kind, delta: h.delta,
    })));
  });
  add("parans", "paransForDegree#nan", [], () => P.paransForDegree(NaN, 31.2, 2000, 1.5));
  add("parans", "paransForDegree#nanlat", [], () => P.paransForDegree(10, NaN, 2000, 1.5));
  [[31.2, 1990], [60, 2000], [89.9, 2000], [-60, 1990], [NaN, 2000]].forEach(([lat, year]) => {
    add("parans", "circumpolarSplit", [lat, year], () => {
      const s = P.circumpolarSplit(lat, year);
      return { always: s.always.map((x) => x.name_en), never: s.never.map((x) => x.name_en) };
    });
  });
  add("parans", "const", ["PARAN_KINDS"], () => P.PARAN_KINDS);
  add("parans", "const", ["PARAN_ORB_DEFAULT"], () => P.PARAN_ORB_DEFAULT);
  add("parans", "const", ["PARAN_NOTE"], () => P.PARAN_NOTE);

  // 恒星表（原版 divination/data/fixedStars.js）定位字段快照；移动端复用既有随包 fixedStars.js。
  const FS = await loadOriginal({
    entry: `import { FIXED_STARS, PRECESSION_ARCSEC_PER_YEAR } from "./divination/data/fixedStars.js";\nmodule.exports = { FIXED_STARS, PRECESSION_ARCSEC_PER_YEAR };`,
    outFile: "__egypt_fixedstars_oracle.cjs",
  });
  add("fixedStars", "const", ["PRECESSION_ARCSEC_PER_YEAR"], () => FS.PRECESSION_ARCSEC_PER_YEAR);
  add("fixedStars", "catalog", [], () => FS.FIXED_STARS.map((s) => ({
    name_cn: s.name_cn, name_en: s.name_en, magnitude: s.magnitude, isRoyal: !!s.isRoyal,
    lon_1995: s.lon_1995, declination: s.declination,
  })));
  add("fixedStars", "sha", ["divination/data/fixedStars.js"], () => sha256(readOriginal("divination/data/fixedStars.js")));
  add("fixedStars", "shaZeriGods", ["divination/data/egyptianGods.js"], () => sha256(readOriginal("divination/data/egyptianGods.js")));

  const out = {
    schema: "astro-egypt-original-source-oracle/v1",
    meta: {
      basis: "原版 astrostudyui/src 未改动 JS（divination/data/egyptian{Data,Schools,Gods,Parans,DecanImages}.js 与 fixedStars.js）经 esbuild 独立执行；埃及页零后端、零请求，本批金标不含任何后端链路。Egypt 页的「天狼偕日升」一行依赖 /astroextra/analysis 后端，移动端显式标注需后端，不入本金标。",
      originalRoot: "Horosa-Web-App-comprehensively-improved-Windows/local/workspace/Horosa-Web-55c75c5b088252fbd718afeffa6d5bcb59254a0c/astrostudyui/src",
      headerBegin: "/* [vendored-egypt]",
      bodyMark: BODY_MARK,
      testFile: TEST_FILE,
      files,
      reusedVendored: [
        "divination/data/egyptianGods.js → web/src/platform/zeri/egyptianGods.js",
        "divination/data/fixedStars.js → web/src/platform/election/fixedStars.js",
      ],
      realOriginalModules: true,
      caseCount: cases.length,
    },
    cases,
  };
  fs.writeFileSync(FIXTURE, JSON.stringify(out));
  const byModule = {};
  cases.forEach((c) => { byModule[c.module] = (byModule[c.module] || 0) + 1; });
  console.log("EGYPT", cases.length, "cases;", Object.keys(files).length, "vendored files;", JSON.stringify(byModule));
}

main().catch((error) => { console.error(error); process.exitCode = 1; });
