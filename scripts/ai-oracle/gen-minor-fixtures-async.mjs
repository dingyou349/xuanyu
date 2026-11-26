/**
 * 为「次要推运族」金标补 3 个 async 键的输入夹具（task-20 批次二）。
 *
 * 说明（如实标注）：
 *  - chartObj 与既有 5 键同源（tests/fixtures/astro-classical-original-source-oracle.json cases[5].chart，
 *    原版 oracle 用例的夜生盘），保证同一次切换输入不漂移。
 *  - `result` / `results` 是**结构夹具**：字段名与原生回包逐字对齐
 *    （planetaryarc ← direction/AstroPlanetaryArcNativePanel.tsx 的 ArcResponse；
 *     jaynesprog ← direction/AstroDeclinationOriginalPanel.tsx 的 DeclinationProgressionResult；
 *     extrareturns ← 原版 /astroextra/planetreturn 回包 {returns:[{which,date,time,passes,natalLon}]}）。
 *    其中的星位/日期取自真实录制盘或按结构枚举，仅用于验证**格式层逐字节一致**，不代表星历真值。
 *
 * 运行：node scripts/ai-oracle/gen-minor-fixtures-async.mjs
 */
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const REPO = path.resolve(HERE, "../..");
const WEB = path.join(REPO, "web");
const FIXTURES = path.join(WEB, "tests", "fixtures", "ai-minor-fixtures.json");
const CLASSICAL = path.join(WEB, "tests", "fixtures", "astro-classical-original-source-oracle.json");

const fixtures = JSON.parse(readFileSync(FIXTURES, "utf8"));
const classical = JSON.parse(readFileSync(CLASSICAL, "utf8"));
const chart = classical.cases[5].chart;
const objects = chart.chart.objects || [];
const houses = chart.chart.houses || [];
const baseChartObj = fixtures.cases.balbillus.chartObj;

const lonOf = (id) => {
  const hit = objects.find((o) => o.id === id);
  return hit && Number.isFinite(hit.lon) ? hit.lon : null;
};

// ── planetaryarc：原生 ArcResponse 形状（objects/houses 真实；aspects 为结构夹具）──
const ARC_SOURCES = ["Moon", "Sun", "Mars"];
fixtures.cases.planetaryarc = {
  chartObj: baseChartObj,
  opts: { arcSource: "Moon", datetime: "2026-10-19 12:00:00", asporb: 1, nodeRetrograde: false },
  result: {
    arcSource: "Moon",
    rotation: 12.3456,
    target: { date: "2026-10-19", time: "12:00:00", jd: 2461334.0 },
    chart: {
      objects: objects.map((o) => ({ id: o.id, lon: o.lon, sign: o.sign, signlon: o.signlon })),
      houses: houses.map((h) => ({ id: h.id, lon: h.lon })),
      aspects: ARC_SOURCES.map((directId, i) => ({
        directId,
        objects: [
          { natalId: "Sun", aspect: 0, delta: 0.42 + i },
          { natalId: "Moon", aspect: 90, delta: -0.87 + i },
          { natalId: "Asc", aspect: 180, delta: 1.23 - i },
        ],
      })),
    },
  },
};

// ── jaynesprog：原生 DeclinationProgressionResult 形状（natalDeclinations 真实黄经；赤纬为结构夹具）──
const declOf = (id, base) => {
  const lon = lonOf(id);
  return { id, decl: Number.isFinite(lon) ? Number((((lon % 90) - 45) / 2).toFixed(3)) : base };
};
const methodBlock = (method, dt, extra) => ({
  method,
  progressedDate: { datetime: dt },
  natalDeclinations: objects.slice(0, 6).map((o, i) => ({ id: o.id, decl: Number((10 + i * 3.5).toFixed(2)) })),
  declinations: objects.slice(0, 6).map((o, i) => ({ id: o.id, decl: Number((11 + i * 3.5 + extra).toFixed(2)) })),
  parallels: [
    { a: "Sun", b: "Moon", type: "parallel", orb: 0.21 },
    { a: "Mars", b: "Venus", type: "contraparallel", orb: 0.06 },
  ],
});
fixtures.cases.jaynesprog = {
  chartObj: baseChartObj,
  opts: { targetDate: "2026-10-19", targetTime: "12:00:00", minorVariant: "synodic" },
  result: {
    methods: [
      methodBlock("secondary", "2026-10-19 12:00:00", 0),
      methodBlock("tertiary", "2026-10-19 12:00:00", 0.4),
      methodBlock("minor", "2026-10-19 12:00:00", 0.8),
    ],
    natalDeclinations: objects.slice(0, 6).map((o, i) => ({ id: o.id, decl: Number((9 + i * 3.2).toFixed(2)) })),
  },
};

// ── extrareturns：/astroextra/planetreturn 回包形状（三体 × 5 回；含逆行三过）──
const returnsFor = (body, count, offset) => ({
  returns: Array.from({ length: count }, (_, i) => ({
    which: i + 1,
    date: `${2026 + Math.round((i + 1) * offset)}-0${((i % 9) + 1)}-1${i % 9}`,
    time: `1${i % 10}:2${i % 6}:0${i % 9}`,
    passes:
      i === 1
        ? [
            { date: `${2027 + i}-03-04`, retrograde: false },
            { date: `${2027 + i}-07-11`, retrograde: true },
            { date: `${2027 + i}-11-28`, retrograde: false },
          ]
        : undefined,
  })),
  natalLon: Number((lonOf(body) ?? 123.456).toFixed(4)),
});
fixtures.cases.extrareturns = {
  chartObj: baseChartObj,
  results: {
    Saturn: returnsFor("Saturn", 5, 29),
    Jupiter: returnsFor("Jupiter", 5, 12),
    Node: returnsFor("North Node", 5, 18),
  },
};

fixtures.note = `${fixtures.note}\n\n[批次二补记] planetaryarc/jaynesprog/extrareturns 的 result(s) 为结构夹具（字段与原生回包逐字对齐），仅验证格式层逐字节一致，不代表星历真值。`;

writeFileSync(FIXTURES, `${JSON.stringify(fixtures, null, 2)}\n`, "utf8");
console.log(`[minor-fixtures-async] 已补 3 键夹具 → ${path.relative(REPO, FIXTURES)}`);
for (const key of ["planetaryarc", "jaynesprog", "extrareturns"]) {
  console.log(`  ${key}: ${Object.keys(fixtures.cases[key]).join(", ")}`);
}
