// 合盘（relativechart）未尽诸法移植：vendored 文件生成 + 原版金标冻结。
//
// 原版链路（星阙 Windows）：
//   前端 astrostudyui/src：
//     components/astro/AstroRelative.js（合盘宿主，六页签）
//       → components/relative/{AstroCompare,AstroTimeSpace,AstroMarks,AstroRelativeScore}.js
//       → components/relative/{MidpointInfo,AspectInfo,AntisciaInfo}.js（信息面板）
//     纯函数引擎：utils/uranianDial.js（中点/合成/映点/合盘接触/行星图/和点/差距/太阳弧…）
//   后端 astropy（前端各页签的取数源，全部为纯算法）：
//     astrostudy/modern/chartcomp.py        （比较/影响：互摄相位+中点接触+映点/反映点）
//     astrostudy/modern/chartcomposite.py   （组合盘：逐因子短弧中点 + 整宫分宫）
//     astrostudy/modern/chartsynastry.py    （影响盘：把对方星位搬进本盘）
//     astrostudy/modern/charttmspace.py     （时空中点盘：时间中点 + 空间中点起真盘）
//     astrostudy/modern/chartmarks.py       （马克斯盘：中点盘与两盘的二次中点）
//     astrostudy/germany/midpoint.py        （中点表：短弧中点 + 浮点去重 + 按黄经排序）
//     astrostudy/helper.py                  （getMiddleDate 儒略日中点 / getMiddleSpace 短弧空间中点）
//     astrostudy/astroextra.py              （score_relative_comp 关系量化评分纯函数 + 权重表）
//
// 本脚本：
//   ① 把 utils/uranianDial.js 按「正文逐字 + 仅声明变更」随包到 web/src/platform/relative/；
//   ② 用 esbuild 直接执行**未改动的原版** utils/uranianDial.js 冻结 JS 纯函数金标；
//   ③ 用 python -I 直接执行**未改动的原版** astropy 模块（helper / astroextra / modern.* /
//      germany.midpoint，后者按原版方法用 shim 因子喂进真函数体）冻结金标；
//   ④ 对 3 组真实出生对，冻结五法（比较/组合/影响/时空中点/马克斯）与关系量化的原版输出摘要
//      —— 供 web 侧移植件（TS 端口 + vendored JS）逐例回放比对。
//
// 运行：node scripts/generate-relative-extra-oracle.cjs
// 产出：① web/src/platform/relative/uranianDial.js（vendored）
//      ② web/tests/fixtures/relative-extra-original-source-oracle.json（sha256 + 金标 cases）
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const crypto = require("node:crypto");
const Module = require("node:module");
const { spawnSync } = require("node:child_process");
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
const ASTROPY = path.join(wsRoot, "astropy");
const OUT_DIR = path.join(repoRoot, "web", "src", "platform", "relative");
const FIXTURE = path.join(repoRoot, "web", "tests", "fixtures", "relative-extra-original-source-oracle.json");

const sha256 = (buf) => crypto.createHash("sha256").update(buf).digest("hex");
const HEADER_BEGIN = "/* [vendored-relative]";
const BODY_MARK = "// ── vendored-body-begin ──\r\n";
const eol = (s) => s.replace(/\n/g, "\r\n");
const readOriginal = (rel) => fs.readFileSync(path.join(SRC, rel.split("/").join(path.sep)));
const NAN = "__NaN__";

// ─────────────────────── ① 整文件 vendored：仅改写 import 说明符 ───────────────────────
// utils/uranianDial.js 为自含纯函数模块（零 import），随包后正文与原版逐字节一致。
const VENDORED_SOURCES = ["utils/uranianDial.js"];

const occurrences = (text, needle) => {
  if (!needle) return 0;
  let n = 0;
  let at = text.indexOf(needle);
  while (at >= 0) { n += 1; at = text.indexOf(needle, at + needle.length); }
  return n;
};
function applyOps(originalText, ops, label) {
  let text = originalText;
  ops.forEach((op, i) => {
    const from = eol(op.from);
    const to = eol(op.to);
    const n = occurrences(text, from);
    if (n !== op.count) throw new Error(`${label} op#${i} 期望 ${op.count} 处 ${JSON.stringify(from)}，实得 ${n}`);
    text = text.split(from).join(to);
  });
  return text;
}
function headerFor(entry, originalSha, testFile) {
  const lines = [
    `${HEADER_BEGIN} 星阙原版逐字移植（Windows Horosa-Web）`,
    ` * 原版路径: ${entry.source}`,
    ` * 原版 sha256: ${originalSha}`,
    ` * 归一化 ${entry.ops.length} 处声明变更（import 路径 / require→import / JSX 扩展名），逐条见`,
    ` *   web/tests/fixtures/relative-extra-original-source-oracle.json（meta.files["${entry.name}"].normalizations）`,
    ` * 正文与原版逐字一致；还原校验: ${testFile}`,
    ` */`,
  ];
  return eol(lines.join("\n"));
}
function writeVendoredFiles() {
  const files = {};
  fs.mkdirSync(OUT_DIR, { recursive: true });
  for (const source of VENDORED_SOURCES) {
    const name = source.slice(source.lastIndexOf("/") + 1);
    const originalBytes = readOriginal(source);
    const originalText = originalBytes.toString("utf8");
    const ops = [];
    const body = applyOps(originalText, ops, name);
    const vendored = headerFor({ name, source, ops }, sha256(originalBytes), "web/tests/relative-chart-contracts-unit.test.ts")
      + BODY_MARK + body;
    fs.writeFileSync(path.join(OUT_DIR, name), Buffer.from(vendored, "utf8"));
    files[name] = {
      source,
      kind: "js",
      originalSha256: sha256(originalBytes),
      vendoredSha256: sha256(Buffer.from(vendored, "utf8")),
      normalizations: ops.map((op) => ({ op: "sub", from: eol(op.from), to: eol(op.to), count: op.count })),
    };
    console.log(`已写出 vendored ${name}（原版 sha256 ${sha256(originalBytes).slice(0, 12)}…）`);
  }
  return files;
}

// ─────────────────────── ② JS 金标：esbuild 直执行未改动原版 ───────────────────────
async function bundleOriginal(entrySource, resolveDir, entryName) {
  const origPlugin = {
    name: "relative-original-resolve",
    setup(build) {
      build.onResolve({ filter: /^@orig:/ }, (args) => ({
        path: path.join(SRC, args.path.slice("@orig:".length).split("/").join(path.sep)) + ".js",
      }));
    },
  };
  const bundle = await esbuild.build({
    stdin: { contents: entrySource, resolveDir, sourcefile: entryName, loader: "js" },
    bundle: true, write: false, platform: "node", format: "cjs", target: "node20",
    logLevel: "warning", plugins: [origPlugin],
  });
  const outPath = path.join(resolveDir, `__${entryName}.cjs`);
  const mod = new Module(outPath);
  mod.filename = outPath;
  mod.paths = module.paths;
  mod._compile(bundle.outputFiles[0].text, outPath);
  return mod.exports;
}

const DIAL_FUNCTIONS = [
  "projectToDial", "midpoint", "dialSeparation", "cursorReadout", "midpointTree", "spreadDialAngles",
  "equalHouseFramework", "planetHouse", "antiscion", "contraAntiscion", "planetaryPictures", "midpointList",
  "spiegelContacts", "sumPoint", "arcOpening", "sumList", "differenceList", "solarArcDirections",
  "crossContacts", "rectificationHits", "compositeChart", "midpointHubs",
];

/** 金标输入先经 JSON 定型：NaN → 哨兵、undefined 键消失；重放侧同式还原。 */
function jsonStable(value) {
  return JSON.parse(JSON.stringify(value, (_k, v) => (typeof v === "number" && Number.isNaN(v) ? NAN : v)));
}
const setLit = (ids) => ({ __set: ids });
const reviveNum = (v) => (v === NAN ? NaN : v);

/** 点集（恒星黄经口径；含边界：0/360/负值/极大）。 */
const POINT_SETS = [
  { label: "classic6", points: [["Sun", 100.5], ["Moon", 210.25], ["Mercury", 118.75], ["Venus", 55.5], ["Mars", 12.25], ["Jupiter", 300.75], ["Saturn", 350.5]] },
  { label: "wrap", points: [["Sun", 0], ["Moon", 359.999], ["Mercury", 180], ["Venus", 90], ["Mars", 270], ["Jupiter", 45], ["Saturn", 315]] },
  { label: "dup", points: [["Sun", 12.5], ["Moon", 12.5], ["Mercury", 192.5], ["Venus", 12.5]] },
  { label: "pair", points: [["Sun", 7.5], ["Moon", 42.5]] },
  { label: "neg", points: [["Sun", -30], ["Moon", 400], ["Mercury", 1e3 + 0.25]] },
  { label: "five", points: [["Sun", 100.5], ["Moon", 210.25], ["Mercury", 118.75], ["Venus", 55.5], ["Mars", 12.25]] },
];
const PERSONAL = ["Sun", "Moon", "Asc", "MC"];
const URN = ["Cupido", "Hades", "Zeus"];

function jsCase(fn, label, args, invoke) {
  let expected;
  try {
    const value = invoke();
    expected = value === undefined ? null : jsonStable(value);
  } catch (error) {
    expected = { __error: String((error && error.message) || error) };
  }
  return { fn, label, args: jsonStable(args), expected };
}

function buildJsCases(ORIG) {
  const cases = [];
  const P = (set) => set.points.map(([id, lon]) => ({ id, lon }));

  // ── 标量/二元函数（含边界与 NaN 入参） ──
  [0, 1, 15.5, 29.999, 30, 45, 90, -0.25, 359.999, 360, 372.5, NaN, 1e9, "12.5", null].forEach((v) => {
    [90, 45, 22.5, 11.25].forEach((base) => {
      const arg = v === "12.5" ? 12.5 : v;
      cases.push(jsCase("projectToDial", `projectToDial(${String(v)},${base})`, [arg, base],
        () => ORIG.projectToDial(Number.isNaN(arg) ? NaN : arg, base)));
    });
  });
  [[0, 0], [0, 180], [355, 5], [10, 350], [0, 179.999], [90, 270], [42.5, 222.5], [-30, 400], [12.5, 12.5], [100.5, 210.25]].forEach(([a, b]) => {
    cases.push(jsCase("midpoint", `midpoint(${a},${b})`, [a, b], () => ORIG.midpoint(a, b)));
  });
  [[0, 90], [0, 45], [0, 180], [355, 5], [100.5, 210.25], [12.5, 192.5], [-30, 400]].forEach(([a, b]) => {
    [90, 45, 22.5, 360].forEach((base) => {
      cases.push(jsCase("dialSeparation", `dialSeparation(${a},${b},${base})`, [a, b, base],
        () => ORIG.dialSeparation(a, b, base)));
    });
  });
  [[0, 1], [15, 345], [12.5, 12.5], [-30, 400], [1e3 + 0.25, 0.25]].forEach(([a, b]) => {
    cases.push(jsCase("antiscion", `antiscion(${a})`, [a], () => ORIG.antiscion(a)));
    cases.push(jsCase("contraAntiscion", `contraAntiscion(${a})`, [a], () => ORIG.contraAntiscion(a)));
    cases.push(jsCase("sumPoint", `sumPoint(${a},${b})`, [a, b], () => ORIG.sumPoint(a, b)));
    cases.push(jsCase("arcOpening", `arcOpening(${a},${b})`, [a, b], () => ORIG.arcOpening(a, b)));
  });
  [0, 15.5, 45, 90, 179.999, 180, 270, 359.9, -45].forEach((anchor) => {
    cases.push(jsCase("equalHouseFramework", `equalHouseFramework(${anchor})`, [anchor], () => ORIG.equalHouseFramework(anchor)));
  });
  {
    const cusps = ORIG.equalHouseFramework(15);
    [0, 14.999, 15, 44.999, 344.9, 359.9, -0.1, 400].forEach((lon) => {
      cases.push(jsCase("planetHouse", `planetHouse(${lon},equalHouse(15))`, [lon, cusps], () => ORIG.planetHouse(lon, cusps)));
    });
  }
  [
    [[{ displayAngle: 359 }, { displayAngle: 0.5 }, { displayAngle: 1 }, { displayAngle: 1.2 }], 4],
    [[{ displayAngle: 0 }], 4],
    [[{ displayAngle: 10 }, { displayAngle: 10 }, { displayAngle: 10 }], 12],
  ].forEach(([items, gap], i) => {
    cases.push(jsCase("spreadDialAngles", `spreadDialAngles#${i}(gap=${gap})`, [items, gap], () => ORIG.spreadDialAngles(items, gap)));
  });

  // ── 点集级扫描器 ──
  POINT_SETS.forEach((set) => {
    const pts = P(set);
    [90, 45, 360].forEach((base) => {
      [1, 2.5].forEach((orb) => {
        cases.push(jsCase("midpointTree", `midpointTree(${set.label},${base},${orb})`, [pts, base, orb, null],
          () => ORIG.midpointTree(pts, base, orb, null)));
        cases.push(jsCase("midpointTree", `midpointTree(${set.label},${base},${orb},personal)`,
          [pts, base, orb, { onlyPersonal: true, personal: setLit(PERSONAL), orbPersonal: 3 }],
          () => ORIG.midpointTree(pts, base, orb, { onlyPersonal: true, personal: new Set(PERSONAL), orbPersonal: 3 })));
        cases.push(jsCase("midpointHubs", `midpointHubs(${set.label},${base},${orb})`,
          [pts, base, orb, { personal: setLit(PERSONAL) }],
          () => ORIG.midpointHubs(pts, base, orb, { personal: new Set(PERSONAL) })));
      });
      cases.push(jsCase("midpointList", `midpointList(${set.label},${base})`, [pts, base, { personal: setLit(PERSONAL), uranian: setLit(URN) }],
        () => ORIG.midpointList(pts, base, { personal: new Set(PERSONAL), uranian: new Set(URN) })));
      cases.push(jsCase("midpointList", `midpointList(${set.label},${base},includeSum)`,
        [pts, base, { includeSum: true, personal: setLit(PERSONAL) }],
        () => ORIG.midpointList(pts, base, { includeSum: true, personal: new Set(PERSONAL) })));
      cases.push(jsCase("sumList", `sumList(${set.label},${base})`, [pts, base, { personal: setLit(PERSONAL) }],
        () => ORIG.sumList(pts, base, { personal: new Set(PERSONAL) })));
      cases.push(jsCase("differenceList", `differenceList(${set.label},${base})`, [pts, base, { personal: setLit(PERSONAL) }],
        () => ORIG.differenceList(pts, base, { personal: new Set(PERSONAL) })));
      [0.5, 1.5].forEach((orb) => {
        cases.push(jsCase("spiegelContacts", `spiegelContacts(${set.label},${base},${orb})`, [pts, base, orb, { personal: setLit(PERSONAL) }],
          () => ORIG.spiegelContacts(pts, base, orb, { personal: new Set(PERSONAL) })));
        cases.push(jsCase("spiegelContacts", `spiegelContacts(${set.label},${base},${orb},ext15)`,
          [pts, base, orb, { personal: setLit(PERSONAL), extendedAxes: true, orbPersonal: 4 }],
          () => ORIG.spiegelContacts(pts, base, orb, { personal: new Set(PERSONAL), extendedAxes: true, orbPersonal: 4 })));
      });
      cases.push(jsCase("crossContacts", `crossContacts(${set.label}×dup,${base},2)`, [pts, P(POINT_SETS[0]), base, 2],
        () => ORIG.crossContacts(pts, P(POINT_SETS[0]), base, 2)));
    });
    [1, 2].forEach((orb) => {
      cases.push(jsCase("cursorReadout", `cursorReadout(${set.label},0,90,${orb})`, [pts, 0, 90, orb, null],
        () => ORIG.cursorReadout(pts, 0, 90, orb, null)));
      cases.push(jsCase("cursorReadout", `cursorReadout(${set.label},0,90,${orb},sum+arc)`,
        [pts, 0, 90, orb, { sum: true, arc: true, personal: setLit(PERSONAL), onlyPersonal: true, orbPersonal: 3 }],
        () => ORIG.cursorReadout(pts, 0, 90, orb, { sum: true, arc: true, personal: new Set(PERSONAL), onlyPersonal: true, orbPersonal: 3 })));
      cases.push(jsCase("planetaryPictures", `planetaryPictures(${set.label},90,${orb})`,
        [pts, 90, orb, { personal: setLit(PERSONAL), uranian: setLit(URN), limit: 12 }],
        () => ORIG.planetaryPictures(pts, 90, orb, { personal: new Set(PERSONAL), uranian: new Set(URN), limit: 12 })));
      cases.push(jsCase("solarArcDirections", `solarArcDirections(${set.label},90,${orb})`,
        [pts, 90, { targetAge: 30, win: 1 }],
        () => ORIG.solarArcDirections(pts, 90, { targetAge: 30, win: 1 })));
      cases.push(jsCase("solarArcDirections", `solarArcDirections(${set.label},90,naibod,max56)`,
        [pts, 90, { saKey: "naibod", targetAge: 12, maxAge: 56 }],
        () => ORIG.solarArcDirections(pts, 90, { saKey: "naibod", targetAge: 12, maxAge: 56 })));
      cases.push(jsCase("solarArcDirections", `solarArcDirections(${set.label},45,cardan)`,
        [pts, 45, { saKey: "cardan", targetAge: 40 }],
        () => ORIG.solarArcDirections(pts, 45, { saKey: "cardan", targetAge: 40 })));
    });
    cases.push(jsCase("compositeChart", `compositeChart(${set.label},${POINT_SETS[1].label})`, [pts, P(POINT_SETS[1])],
      () => ORIG.compositeChart(pts, P(POINT_SETS[1]))));
    cases.push(jsCase("compositeChart", `compositeChart(${set.label},[])`, [pts, []], () => ORIG.compositeChart(pts, [])));
    cases.push(jsCase("compositeChart", `compositeChart([],${set.label})`, [[], pts], () => ORIG.compositeChart([], pts)));
  });
  // 校时命中：事件表 × 角轴 × 本命点
  {
    const natal = P(POINT_SETS[0]);
    [
      { events: [{ label: "婚", years: 29.5 }, { years: 41 }], angles: { mc: 180.75, asc: 90.5 }, base: 90, orb: 1, rate: undefined },
      { events: [{ years: "12" }, { years: null }, { label: " ", years: 3 }], angles: { asc: 0 }, base: 45, orb: 0.5, rate: 0.9856473 },
      { events: [], angles: {}, base: 90, orb: 1, rate: 1 },
    ].forEach((v, i) => {
      cases.push(jsCase("rectificationHits", `rectificationHits#${i}`, [v.events, v.angles, natal, v.base, v.orb, v.rate],
        () => (v.rate === undefined
          ? ORIG.rectificationHits(v.events, v.angles, natal, v.base, v.orb, undefined)
          : ORIG.rectificationHits(v.events, v.angles, natal, v.base, v.orb, v.rate))));
    });
  }
  return cases;
}

// ─────────────────────── ③ Python 金标：python -I 直执行未改动原版 ───────────────────────
const PY_DRIVER = `# 合盘金标驱动：只 import 未改动的原版 astropy 模块并调用，绝不改其代码。
import sys, json
sys.dont_write_bytecode = True
astro_root = sys.argv[1]
cases = json.load(open(sys.argv[2], encoding="utf-8"))
sys.path.insert(0, astro_root)
from astrostudy import helper
from astrostudy import astroextra
from astrostudy.modern.chartcomp import ChartComp
from astrostudy.modern.chartcomposite import ChartComposite
from astrostudy.modern.chartsynastry import ChartSynastry
from astrostudy.modern.charttmspace import ChartTimeSpace
from astrostudy.modern.chartmarks import ChartMarks
from astrostudy.germany.midpoint import MidPoint
from flatlib.object import GenericObject
from flatlib import const
import jsonpickle


class _Obj:
    """与 flatlib GenericObject 同构的最小因子：id 直写、lon 走 relocate（sign/signlon 同步）。"""

    def __init__(self, i, lon):
        self.id = i
        self.type = const.OBJ_GENERIC
        self._generic = GenericObject()
        self._generic.id = i
        self._generic.relocate(float(lon))
        self.lon = self._generic.lon
        self.sign = self._generic.sign
        self.signlon = self._generic.signlon

    def __repr__(self):
        return "Obj(%s,%r)" % (self.id, self.lon)


class _Chart:
    def __init__(self, objs, angles=None):
        self.objects = list(objs)
        self.angles = list(angles or [])

    def getObject(self, oid):
        for o in list(self.objects) + list(self.angles):
            if o.id == oid:
                return o
        raise KeyError(oid)

    def getAngle(self, oid):
        for o in self.angles:
            if o.id == oid:
                return o
        raise KeyError(oid)


class _Per:
    def __init__(self, objs, angles=None):
        self.chart = _Chart(objs, angles)


def _chart_pair(pair):
    inner = dict(pair["inner"])
    outer = dict(pair["outer"])
    # webmodernsrv.relative 同款缺省（原版路由在调用五法之前逐盘灌入）
    for item in (inner, outer):
        item.setdefault("tradition", False)
        item.setdefault("predictive", False)
        item.setdefault("hsys", 0)
        item.setdefault("zodiacal", 0)
        item.setdefault("siderealAyanamsa", "")
    return inner, outer


def run_middle(case):
    return helper.getMiddleDate(*case["args"])


def run_middle_space(case):
    return helper.getMiddleSpace(*case["args"])


def run_score(case):
    return astroextra.score_relative_comp(case["comp"])


def run_midpoints(case):
    objs = [_Obj(i, lon) for i, lon in case["factors"]]
    per = _Per(objs)
    mp = MidPoint(per)
    return mp.getMidpoints()


def run_contacts(case):
    a = [_Obj(i, lon) for i, lon in case["a"]]
    b = [_Obj(i, lon) for i, lon in case["b"]]
    # 原版 perchart.setupPlanets 同款灌值：用 flatlib 自己的 antiscia()/cantiscia()（浮点运算次序逐位同源）
    for o in a + b:
        o._generic.lon = o.lon
        o._generic.signlon = o.signlon
        o._generic.sign = o.sign
        antipnt = o._generic.antiscia()
        cantipnt = o._generic.cantiscia()
        o.antisciaPoint = {"sign": antipnt.sign, "signlon": antipnt.signlon, "lon": antipnt.lon}
        o.cantisciaPoint = {"sign": cantipnt.sign, "signlon": cantipnt.signlon, "lon": cantipnt.lon}
    kind = case["kind"]
    out = {}
    if kind in ("anti", "canti"):
        fn = ChartComp.antiAtoB if kind == "anti" else ChartComp.cantiAtoB
        out["rows"] = fn(None, a, b)
    elif kind == "midpoint":
        chart_a = _Per(a)
        chart_b = _Per(b)
        out["rows"] = ChartComp.midpointAtoB(None, chart_a, chart_b)
    return out


def _digest_chart(chart_obj):
    """响应里 inner/outer 的摘要：星体（id→lon，按 getChartObj 原序）+ 四轴 + 宫头。"""
    chart = chart_obj.get("chart") if isinstance(chart_obj, dict) else None
    if chart is None:
        return None
    objects = chart.get("objects") or []
    return {
        "objects": [{"id": o.get("id"), "lon": o.get("lon"), "signlon": o.get("signlon"), "sign": o.get("sign")} for o in objects],
        "houses": [{"id": h.get("id"), "lon": h.get("lon")} for h in (chart.get("houses") or [])],
    }


def _digest_comp(comp):
    def rows(key):
        out = []
        for row in (comp.get(key) or []):
            out.append({"id": row.get("id"), "objects": [{"id": o.get("id"), "aspect": o.get("aspect"), "delta": o.get("delta")} for o in (row.get("objects") or [])]})
        return out

    def contacts(key):
        out = []
        for row in (comp.get(key) or []):
            out.append({"idA": row.get("idA"), "idB": row.get("idB"), "delta": row.get("delta")})
        return out

    mid = {}
    for k, arr in (comp.get("inToOutMidpoint") or {}).items():
        mid[k] = [{"midpoint": {"idA": m["midpoint"].get("idA"), "idB": m["midpoint"].get("idB"), "lon": m["midpoint"].get("lon")},
                   "delta": m.get("delta"), "aspect": m.get("aspect")} for m in arr]
    mid_oi = {}
    for k, arr in (comp.get("outToInMidpoint") or {}).items():
        mid_oi[k] = [{"midpoint": {"idA": m["midpoint"].get("idA"), "idB": m["midpoint"].get("idB"), "lon": m["midpoint"].get("lon")},
                      "delta": m.get("delta"), "aspect": m.get("aspect")} for m in arr]
    return {
        "inner": _digest_chart(comp.get("inner")),
        "outer": _digest_chart(comp.get("outer")),
        "inToOutAsp": rows("inToOutAsp"),
        "outToInAsp": rows("outToInAsp"),
        "inToOutAnti": contacts("inToOutAnti"),
        "outToInAnti": contacts("outToInAnti"),
        "inToOutCAnti": contacts("inToOutCAnti"),
        "outToInCAnti": contacts("outToInCAnti"),
        "inToOutMidpoint": mid,
        "outToInMidpoint": mid_oi,
    }


def _json(obj):
    return json.loads(jsonpickle.encode(obj, unpicklable=False, keys=True))


def run_pair(pair):
    inner, outer = _chart_pair(pair)
    comp = ChartComp(inner, outer).compute()
    score = astroextra.score_relative_comp(comp)
    composite = _json(ChartComposite(dict(inner), dict(outer)).compute())
    synastry = _json(ChartSynastry(dict(inner), dict(outer)).compute())
    timespace = _json(ChartTimeSpace(dict(inner), dict(outer)).compute())
    marks = _json(ChartMarks(dict(inner), dict(outer)).compute())
    return {
        "comp": _digest_comp(_json(comp)),
        "score": score,
        "composite": _digest_chart(composite),
        "synastry": {"inner": _digest_chart(synastry.get("inner")), "outer": _digest_chart(synastry.get("outer")),
                     "innerOrgAngles": [{"id": a.get("id"), "lon": a.get("lon")} for a in (synastry.get("inner", {}).get("orgAngles") or [])],
                     "outerOrgAngles": [{"id": a.get("id"), "lon": a.get("lon")} for a in (synastry.get("outer", {}).get("orgAngles") or [])]},
        "timespace": {"params": (timespace.get("params") or {}), "chart": _digest_chart(timespace)},
        "marks": {"inner": _digest_chart(marks.get("inner")), "outer": _digest_chart(marks.get("outer")),
                  "innerParams": (marks.get("inner", {}).get("params") or {}), "outerParams": (marks.get("outer", {}).get("params") or {})},
    }


def main():
    out = {"middle": [], "middleSpace": [], "score": [], "midpoints": [], "contacts": [], "pairs": []}
    for case in cases.get("middle", []):
        try:
            out["middle"].append({"label": case["label"], "expected": run_middle(case)})
        except Exception as exc:
            out["middle"].append({"label": case["label"], "expected": {"__error": str(exc)}})
    for case in cases.get("middleSpace", []):
        try:
            out["middleSpace"].append({"label": case["label"], "expected": run_middle_space(case)})
        except Exception as exc:
            out["middleSpace"].append({"label": case["label"], "expected": {"__error": str(exc)}})
    for case in cases.get("score", []):
        try:
            out["score"].append({"label": case["label"], "expected": run_score(case)})
        except Exception as exc:
            out["score"].append({"label": case["label"], "expected": {"__error": str(exc)}})
    for case in cases.get("midpoints", []):
        try:
            out["midpoints"].append({"label": case["label"], "expected": run_midpoints(case)})
        except Exception as exc:
            out["midpoints"].append({"label": case["label"], "expected": {"__error": str(exc)}})
    for case in cases.get("contacts", []):
        try:
            out["contacts"].append({"label": case["label"], "expected": run_contacts(case)})
        except Exception as exc:
            out["contacts"].append({"label": case["label"], "expected": {"__error": str(exc)}})
    for pair in cases.get("pairs", []):
        try:
            out["pairs"].append({"label": pair["label"], "expected": run_pair(pair)})
        except Exception as exc:
            out["pairs"].append({"label": pair["label"], "expected": {"__error": str(exc)}})
    sys.stdout.reconfigure(encoding="utf-8")
    sys.stdout.write("<<<REL_JSON>>>" + json.dumps(out, ensure_ascii=False) + "<<<REL_JSON_END>>>")


if __name__ == "__main__":
    main()
`;

function runPython(cases) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "horosa-relative-oracle-"));
  const driver = path.join(dir, "relative_oracle_driver.py");
  const casesFile = path.join(dir, "cases.json");
  fs.writeFileSync(driver, PY_DRIVER, "utf8");
  fs.writeFileSync(casesFile, JSON.stringify(cases), "utf8");
  const run = spawnSync("python", ["-I", driver, ASTROPY, casesFile], {
    encoding: "utf8", maxBuffer: 256 * 1024 * 1024, cwd: dir,
  });
  if (run.error) throw run.error;
  const stdout = run.stdout || "";
  if (run.status !== 0) {
    throw new Error(`python 金标驱动退出码 ${run.status}\n${stdout}\n${run.stderr || ""}`);
  }
  const match = /<<<REL_JSON>>>([\s\S]*?)<<<REL_JSON_END>>>/.exec(stdout);
  if (!match) throw new Error(`python 金标驱动未输出金标段：\n${stdout.slice(0, 800)}\n${run.stderr || ""}`);
  fs.rmSync(dir, { recursive: true, force: true });
  return JSON.parse(match[1]);
}

// ─────────────────── ④ 输入构造：真实出生对 + 边界清单 ───────────────────
const PAIRS = [
  {
    label: "2000-01-01 北京 × 2000-08-12 上海（Rust 金标同对）",
    inner: { date: "2000/01/01", time: "12:00:00", zone: "+08:00", lat: "39n54", lon: "116e24" },
    outer: { date: "2000/08/12", time: "06:30:00", zone: "+08:00", lat: "31n14", lon: "121e28" },
  },
  {
    label: "1987-06-15 东京 × 1992-02-29 火奴鲁鲁（跨反子午线 + 时区差）",
    inner: { date: "1987/06/15", time: "23:45:00", zone: "+09:00", lat: "35n41", lon: "139e41" },
    outer: { date: "1992/02/29", time: "06:05:00", zone: "-10:00", lat: "21n18", lon: "157w52" },
  },
  {
    label: "1969-12-31 纽约 × 2026-07-18 乌鲁木齐（跨世纪 + 极西时区）",
    inner: { date: "1969/12/31", time: "23:59:00", zone: "-05:00", lat: "40n43", lon: "74w00" },
    outer: { date: "2026/07/18", time: "08:20:00", zone: "+08:00", lat: "43n48", lon: "87e35" },
  },
];

const MIDDLE_DATES = [
  ["2000/01/01", "12:00:00", "2000/08/12", "06:30:00", "+08:00", "+08:00"],
  ["2000/01/01", "12:00:00", "2000/08/12", "06:30:00", "+08:00", "+09:00"],
  ["1987/06/15", "23:45:00", "1992/02/29", "06:05:00", "+09:00", "-10:00"],
  ["1900/01/01", "00:00:00", "1900/01/01", "00:01:00", "+00:00", "+00:00"],
  ["2023/03/22", "03:03:03", "2023/03/22", "03:03:03", "+08:00", "+08:00"],
  ["2026/10/17", "21:20:00", "2026/10/17", "22:40:00", "+08:00", "+08:00"],
  ["-0044/03/15", "10:00:00", "-0044/03/15", "12:00:00", "+01:00", "+01:00"],
  ["-0001/12/31", "23:30:00", "0001/01/01", "00:30:00", "+00:00", "+00:00"],
  ["1969/12/31", "23:59:00", "1970/01/01", "00:01:00", "-05:00", "+05:00"],
  ["0100/02/28", "12:00:00", "0100/03/01", "12:00:00", "+00:00", "+00:00"],
  ["1899/12/31", "23:59:00", "1900/01/01", "00:01:00", "+00:00", "+00:00"],
  ["2000/02/29", "00:30:00", "2000/03/01", "00:30:00", "+00:00", "+00:00"],
  ["1999/12/31", "23:00:00", "1999/12/31", "23:59:00", "+14:00", "-12:00"],
  ["2020/04/23", "00:15:00", "2020/04/23", "00:16:00", "+05:45", "+05:45"],
  ["2024/02/29", "23:45:00", "2024/03/01", "00:15:00", "-03:30", "-03:30"],
  ["2025/12/31", "23:59:59", "2026/01/01", "00:00:01", "+00:00", "+00:00"],
  ["1970/01/01", "00:00:00", "1970/01/01", "00:29:00", "-00:20", "-00:20"],
  ["1600/01/01", "12:00:00", "1600/01/01", "12:01:00", "+00:00", "+00:00"],
  ["1850/06/01", "06:30:00", "1850/06/01", "18:30:00", "+00:00", "+00:00"],
  ["2100/01/01", "00:00:00", "2100/01/01", "00:01:00", "+00:00", "+00:00"],
  ["0004/02/29", "12:00:00", "0004/02/29", "12:01:00", "+00:00", "+00:00"],
  ["2001/09/09", "09:09:09", "2001/09/09", "21:09:09", "+02:00", "-02:00"],
  ["1949/10/01", "15:00:00", "2049/10/01", "15:00:00", "+08:00", "+08:00"],
  ["2026/01/01", "00:00:00", "2026/01/01", "00:59:00", "+00:00", "+00:00"],
].map((args) => ({ label: `getMiddleDate(${args.join("|")})`, args }));

const MIDDLE_SPACES = [
  ["39n54", "116e24", "31n14", "121e28"],
  ["35n41", "139e41", "21n18", "157w52"],
  ["0n00", "0e00", "0n00", "179e59"],
  ["89n59", "0e00", "0n00", "0e00"],
  ["33s52", "151e12", "48n51", "2e21"],
  [39.9, 116.4, 31.2333, 121.4667],
  ["39n54", "116e24", 31.2333, "121e28"],
  ["40.7128", "-74.0060", "43.8", "87.5833"],
  ["51n30", "0w07", "40n42", "74w00"],
  ["35n00", "60e00", "35n00", "120w00"],
  ["-33.8688", "151.2093", "48.8566", "2.3522"],
  ["0n00", "179e59", "0n00", "179w59"],
  ["60n10", "24e56", "60n10", "24e56"],
  ["12n30", "77e36", "13n04", "80e17"],
  ["", "", "", ""],
  ["39n54.5", "116e24.5", "31n14.5", "121e28.5"],
  ["31n14", "121e28", "-31.23", "-121.47"],
  ["64n08", "21w56", "63n26", "10e24"],
  ["7s07", "110e00", "8s30", "115e12"],
  ["22n18", "114e10", "1n17", "103e51"],
].map((args) => ({ label: `getMiddleSpace(${JSON.stringify(args)})`, args }));

const SCORE_COMPS = [
  { label: "空对象", comp: {} },
  { label: "空两键", comp: { outToInAsp: [], inToOutAsp: [] } },
  {
    label: "五相位权重全覆盖",
    comp: {
      outToInAsp: [
        { id: "Sun", objects: [{ id: "Moon", aspect: 0, delta: 0 }, { id: "Venus", aspect: 120, delta: 1.5 }] },
        { id: "Mars", objects: [{ id: "Saturn", aspect: 90, delta: 0.25 }] },
        { id: "Jupiter", objects: [{ id: "Pluto", aspect: 180, delta: 4 }] },
      ],
      inToOutAsp: [
        { id: "Asc", objects: [{ id: "MC", aspect: 60, delta: 7.999 }, { id: "IC", aspect: 60, delta: 8 }] },
      ],
    },
  },
  {
    label: "未列天体默认权重 + 未知相位",
    comp: {
      inToOutAsp: [
        { id: "SomeAsteroid", objects: [{ id: "AnotherOne", aspect: 45, delta: 0.1 }, { id: "Juno", aspect: 120, delta: 2 }] },
        { id: "Cupido", objects: [{ id: "Sun", aspect: 180, delta: 1 }] },
      ],
    },
  },
  {
    label: "orb 字符串/缺 key/超界 orb",
    comp: {
      outToInAsp: [
        { id: "Sun", objects: [{ id: "Mars", aspect: 90, orb: "2.5" }, { id: "Venus", aspect: 60 }] },
        { id: "Moon", objects: [{ id: "Saturn", aspect: 0, orb: "12" }, { id: "Jupiter", aspect: 180, orb: null }] },
      ],
    },
  },
  {
    label: "正分爆表 clamp 100",
    comp: {
      outToInAsp: [
        { id: "Sun", objects: [{ id: "Moon", aspect: 0, delta: 0 }, { id: "Venus", aspect: 120, delta: 0 }] },
        { id: "Asc", objects: [{ id: "MC", aspect: 0, delta: 0 }, { id: "Desc", aspect: 120, delta: 0 }] },
        { id: "Mercury", objects: [{ id: "Jupiter", aspect: 0, delta: 0 }, { id: "Venus", aspect: 120, delta: 0 }] },
        { id: "Jupiter", objects: [{ id: "Sun", aspect: 0, delta: 0 }, { id: "Moon", aspect: 120, delta: 0 }] },
        { id: "Moon", objects: [{ id: "Venus", aspect: 0, delta: 0 }, { id: "Jupiter", aspect: 120, delta: 0 }] },
        { id: "Venus", objects: [{ id: "Sun", aspect: 0, delta: 0 }, { id: "Mercury", aspect: 120, delta: 0 }] },
        { id: "Saturn", objects: [{ id: "Asc", aspect: 0, delta: 0 }, { id: "MC", aspect: 120, delta: 0 }] },
        { id: "MC", objects: [{ id: "Sun", aspect: 0, delta: 0 }] },
      ],
    },
  },
  {
    label: "负分爆表 clamp 0",
    comp: {
      inToOutAsp: [
        { id: "Sun", objects: [{ id: "Mars", aspect: 90, delta: 0 }, { id: "Saturn", aspect: 180, delta: 0 }, { id: "Pluto", aspect: 90, delta: 0 }] },
        { id: "Moon", objects: [{ id: "Saturn", aspect: 90, delta: 0 }, { id: "Mars", aspect: 180, delta: 0 }] },
        { id: "Asc", objects: [{ id: "Saturn", aspect: 90, delta: 0 }, { id: "Pluto", aspect: 180, delta: 0 }] },
        { id: "MC", objects: [{ id: "Mars", aspect: 90, delta: 0 }, { id: "Saturn", aspect: 90, delta: 0 }] },
        { id: "Mercury", objects: [{ id: "Pluto", aspect: 90, delta: 0 }, { id: "Saturn", aspect: 180, delta: 0 }] },
        { id: "Venus", objects: [{ id: "Mars", aspect: 90, delta: 0 }, { id: "Pluto", aspect: 90, delta: 0 }] },
        { id: "Jupiter", objects: [{ id: "Saturn", aspect: 180, delta: 0 }] },
        { id: "Mars", objects: [{ id: "Saturn", aspect: 90, delta: 0 }] },
      ],
    },
  },
  {
    label: ">80 条权重相位截断 + 20 上限",
    comp: {
      inToOutAsp: Array.from({ length: 12 }, (_v, i) => ({
        id: ["Sun", "Moon", "Mercury", "Venus", "Mars", "Jupiter"][i % 6],
        objects: Array.from({ length: 9 }, (_w, j) => ({
          id: ["Saturn", "Asc", "MC", "Venus", "Mars"][j % 5], aspect: [0, 60, 90, 120, 180][j % 5], delta: j * 0.75,
        })),
      })),
    },
  },
  {
    label: "orb 传播：aspect 缺 key 用 delta、两者都缺",
    comp: {
      outToInAsp: [
        { id: "Sun", objects: [{ id: "Moon", aspect: 120, delta: 3 }, { id: "Juno", aspect: 0, delta: "0.75" }] },
        { id: "Venus", objects: [{ id: "Mars", aspect: 90 }] },
      ],
    },
  },
];

const MIDPOINT_FACTORS = [
  ["Sun", 100.5], ["Moon", 210.25], ["Mercury", 118.75], ["Venus", 55.5], ["Mars", 12.25],
  ["Jupiter", 300.75], ["Saturn", 350.5], ["North Node", 40.25], ["South Node", 220.25],
  ["Uranus", 310.5], ["Neptune", 288.25], ["Pluto", 250.75], ["Dark Moon", 15.5], ["Purple Clouds", 33.25],
];
const MIDPOINT_CASES = [
  { label: "全 14 因子", factors: MIDPOINT_FACTORS },
  { label: "乱序输入（仍按原版 LIST_OBJ 归置）", factors: [...MIDPOINT_FACTORS].reverse() },
  { label: "缺 4 因子", factors: MIDPOINT_FACTORS.slice(0, 10) },
  { label: "跨 0° 对（355+5 → 折叠回 0）", factors: [["Sun", 355], ["Moon", 5], ["Mercury", 0.5], ["Venus", 359.5]] },
  { label: "浮点去重（0 与 360）", factors: [["Sun", 0], ["Moon", 360], ["Mercury", 90], ["Venus", 270]] },
  { label: "易占位（Sym 名缺勤）", factors: [["Sun", 1.25], ["Moon", 2.5], ["Mercury", 3.75]] },
  { label: "负值与超界", factors: [["Sun", -5], ["Moon", 725], ["Mercury", 1e3 + 0.5]] },
].map((c) => ({ ...c, kind: "midpoints" }));

const CONTACT_POINTS_A = [
  ["Sun", 100.5], ["Moon", 210.25], ["Asc", 0.5], ["MC", 180.75], ["Venus", 10.0],
];
const CONTACT_POINTS_B = [
  ["Moon", 280.5], ["Mercury", 9.75], ["Mars", 90.4], ["Saturn", 350.25], ["Juno", 190.4],
];
const CONTACT_CASES = [
  { label: "anti A→B", kind: "anti", a: CONTACT_POINTS_A, b: CONTACT_POINTS_B },
  { label: "anti B→A", kind: "anti", a: CONTACT_POINTS_B, b: CONTACT_POINTS_A },
  { label: "canti A→B", kind: "canti", a: CONTACT_POINTS_A, b: CONTACT_POINTS_B },
  { label: "canti B→A", kind: "canti", a: CONTACT_POINTS_B, b: CONTACT_POINTS_A },
  { label: "midpoint A→B", kind: "midpoint", a: CONTACT_POINTS_A, b: CONTACT_POINTS_B },
  { label: "midpoint B→A", kind: "midpoint", a: CONTACT_POINTS_B, b: CONTACT_POINTS_A },
  { label: "anti 跨 0° 折叠", kind: "anti", a: [["Sun", 0.5]], b: [["Moon", 180.25]] },
  { label: "canti 跨 0° 折叠", kind: "canti", a: [["Sun", 0.5]], b: [["Moon", 0.25]] },
  { label: "anti 同名跳过", kind: "anti", a: [["Sun", 5]], b: [["Sun", 185]] },
  { label: "midpoint 空集", kind: "midpoint", a: [["Sun", 5]], b: [] },
];

function buildPythonCases() {
  return {
    middle: MIDDLE_DATES,
    middleSpace: MIDDLE_SPACES,
    score: SCORE_COMPS.map(({ label, comp }) => ({ label, comp })),
    midpoints: MIDPOINT_CASES.map(({ label, factors }) => ({ label, factors })),
    contacts: CONTACT_CASES,
    pairs: PAIRS,
  };
}

async function main() {
  const meta = {
    basis: "原版 astrostudyui/src/utils/uranianDial.js 未改动模块经 esbuild 独立执行；"
      + "原版 astropy 后端（helper / astroextra / modern.chartcomp|chartcomposite|chartsynastry|charttmspace|chartmarks / germany.midpoint）"
      + "未改动模块经 python -I 独立执行（真星历、真两盘）；金标为原版逐例输出。",
    originalRoot: "Horosa-Web-App-comprehensively-improved-Windows/local/workspace/Horosa-Web-55c75c5b088252fbd718afeffa6d5bcb59254a0c/astrostudyui/src",
    astropyRoot: "Horosa-Web-App-comprehensively-improved-Windows/local/workspace/Horosa-Web-55c75c5b088252fbd718afeffa6d5bcb59254a0c/astropy",
    headerBegin: HEADER_BEGIN,
    bodyMark: BODY_MARK,
    files: {},
    python: {
      "astrostudy/helper.py": sha256(fs.readFileSync(path.join(ASTROPY, "astrostudy", "helper.py"))),
      "astrostudy/astroextra.py": sha256(fs.readFileSync(path.join(ASTROPY, "astrostudy", "astroextra.py"))),
      "astrostudy/modern/chartcomp.py": sha256(fs.readFileSync(path.join(ASTROPY, "astrostudy", "modern", "chartcomp.py"))),
      "astrostudy/modern/chartcomposite.py": sha256(fs.readFileSync(path.join(ASTROPY, "astrostudy", "modern", "chartcomposite.py"))),
      "astrostudy/modern/chartsynastry.py": sha256(fs.readFileSync(path.join(ASTROPY, "astrostudy", "modern", "chartsynastry.py"))),
      "astrostudy/modern/charttmspace.py": sha256(fs.readFileSync(path.join(ASTROPY, "astrostudy", "modern", "charttmspace.py"))),
      "astrostudy/modern/chartmarks.py": sha256(fs.readFileSync(path.join(ASTROPY, "astrostudy", "modern", "chartmarks.py"))),
      "astrostudy/germany/midpoint.py": sha256(fs.readFileSync(path.join(ASTROPY, "astrostudy", "germany", "midpoint.py"))),
    },
  };
  meta.files = writeVendoredFiles();

  const entry = [
    "export * from '@orig:utils/uranianDial';",
  ].join("\r\n");
  const ORIG = await bundleOriginal(entry, repoRoot, "relativeUranianDial");
  for (const name of DIAL_FUNCTIONS) {
    if (typeof ORIG[name] !== "function") throw new Error("原版函数未能执行: " + name);
  }
  const jsCases = buildJsCases(ORIG);
  console.log(`JS 金标（uranianDial 原版直执行）：${jsCases.length} 例`);

  const pyCases = buildPythonCases();
  console.log(`python 金标输入：middle ${pyCases.middle.length} / middleSpace ${pyCases.middleSpace.length} / `
    + `score ${pyCases.score.length} / midpoints ${pyCases.midpoints.length} / contacts ${pyCases.contacts.length} / pairs ${pyCases.pairs.length}`);
  const pyOut = runPython(pyCases);

  const cases = {
    middle: MIDDLE_DATES.map((c, i) => ({ label: c.label, args: c.args, expected: pyOut.middle[i].expected })),
    middleSpace: MIDDLE_SPACES.map((c, i) => ({ label: c.label, args: c.args, expected: pyOut.middleSpace[i].expected })),
    score: SCORE_COMPS.map((c, i) => ({ label: c.label, comp: c.comp, expected: pyOut.score[i].expected })),
    midpoints: MIDPOINT_CASES.map((c, i) => ({ label: c.label, factors: c.factors, expected: pyOut.midpoints[i].expected })),
    contacts: CONTACT_CASES.map((c, i) => ({ label: c.label, kind: c.kind, a: c.a, b: c.b, expected: pyOut.contacts[i].expected })),
    pairs: PAIRS.map((c, i) => ({ label: c.label, inner: c.inner, outer: c.outer, expected: pyOut.pairs[i].expected })),
  };
  const pyErrors = [
    ...cases.middle, ...cases.middleSpace, ...cases.score, ...cases.midpoints, ...cases.contacts, ...cases.pairs,
  ].filter((c) => c.expected && c.expected.__error);
  if (pyErrors.length) {
    pyErrors.slice(0, 6).forEach((c) => console.log(`  ! ${c.label}: ${c.expected.__error}`));
    throw new Error(`python 金标出现 ${pyErrors.length} 例异常，拒绝写入夹具`);
  }

  const total = jsCases.length + cases.middle.length + cases.middleSpace.length + cases.score.length
    + cases.midpoints.length + cases.contacts.length + cases.pairs.length;
  const out = {
    schema: "horosa.relative-extra-original-source-oracle/1",
    meta: {
      ...meta,
      golden: {
        jsFunctions: DIAL_FUNCTIONS,
        jsCases: jsCases.length,
        middleCases: cases.middle.length,
        middleSpaceCases: cases.middleSpace.length,
        scoreCases: cases.score.length,
        midpointCases: cases.midpoints.length,
        contactCases: cases.contacts.length,
        realPairs: cases.pairs.length,
        caseCount: total,
      },
    },
    jsCases,
    cases,
  };
  fs.mkdirSync(path.dirname(FIXTURE), { recursive: true });
  fs.writeFileSync(FIXTURE, JSON.stringify(out) + "\n");
  console.log(`已写出 ${FIXTURE}：合计 ${total} 例`);
}

main().catch((error) => { console.error(error && error.stack ? error.stack : error); process.exit(1); });
