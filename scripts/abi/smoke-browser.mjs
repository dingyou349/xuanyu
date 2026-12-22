import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { webTechniqueEndpoints } from "./web-technique-endpoints.mjs";
import { browserCalculationBuild, readPackagedCalculation } from "../../web/scripts/browser-calculation.mjs";
import { loadWasmCore } from "../../web/src/platform/wasmCore.ts";
import { loadDataPackBundles } from "./data-packs.mjs";
import { EPHEMERIS_DIR_ENV, loadEphemerisFiles, loadExtendedEphemeris } from "./ephemeris-files.mjs";
import { loadElectionReferenceCases } from "./election-reference-cases.mjs";
import { replayFormulaWasm } from "./replay-formula-wasm.mjs";

const { values } = parseArgs({ options: { "all-scans": { type: "boolean" }, "release-root": { type: "string" } } });
const allScans = values["all-scans"];
const releaseRoot = values["release-root"];
if (releaseRoot !== undefined && !releaseRoot.trim()) throw new Error("--release-root requires a Web release directory");
if (releaseRoot && Object.keys(process.env).some(name =>
  ["CARGO_TARGET_DIR", EPHEMERIS_DIR_ENV, "XUANYU_BROWSER_WEB_SOURCE"].includes(name.toUpperCase()) && process.env[name])) {
  throw new Error("--release-root requires the repository build, ephemeris and route catalogue paths");
}
const repo = fileURLToPath(new URL("../../", import.meta.url));
const calculation = releaseRoot
  ? await readPackagedCalculation(releaseRoot, browserCalculationBuild(repo, { XUANYU_BROWSER_CALCULATION: "1" }).assets)
  : undefined;
const wasmPath = resolve(process.env.CARGO_TARGET_DIR || "target", "wasm32-unknown-unknown/abi/xuanyu_core_abi.wasm");
const wasm = calculation?.wasm ?? await readFile(wasmPath);
let historical;
const historicalFiles = new Set();
let localDataPacks;
const loadedDataPacks = new Set();
const core = await loadWasmCore({
  wasmUrl: "https://test.invalid/engine.wasm",
  fetchImpl: async () => new Response(wasm),
  loadEphemeris(name) {
    if (calculation) {
      const content = calculation.historical.get(name);
      if (content) historicalFiles.add(name);
      return content;
    }
    historical ??= loadExtendedEphemeris();
    const file = historical.files.find(file => file.name === name);
    if (!file) return undefined;
    historicalFiles.add(name);
    return historical.bytes.subarray(file.offset, file.offset + file.size);
  },
  loadDataPack(packId) {
    if (calculation?.dataPacks) {
      const entries = calculation.dataPacks.get(packId);
      if (entries) loadedDataPacks.add(packId);
      return entries;
    }
    if (!localDataPacks) {
      localDataPacks = new Map(loadDataPackBundles({ repoRoot: repo }).map(pack => [
        pack.id,
        pack.files.map(({ name, offset, size }) => ({
          name,
          bytes: pack.bytes.subarray(offset, offset + size),
        })),
      ]));
    }
    const entries = localDataPacks.get(packId);
    if (entries) loadedDataPacks.add(packId);
    return entries;
  },
});
for (const file of calculation?.ephemeris ?? loadEphemerisFiles().files) core.addEphemeris(file.name, file.bytes);
core.setNow("2026-11-24T22:29:00+08:00");

const formula = await replayFormulaWasm(core);
assert.deepEqual(formula.failures, []);

const params = { date: "1990-05-18", time: "10:00:00", zone: "+08:00", latitude: 30.25, longitude: 120.16666666667, gender: "male" };
const flat = { ...params, lat: "30n15", lon: "120e10", birth: "1990-05-18 10:00:00" };
const natal = { kind: "astrology", name: "Browser smoke", params };

function request(path, body, expected = 200) {
  let output;
  try { output = core.request(JSON.stringify({ path, body })); }
  catch (error) { throw new Error(`Browser WASM trapped on ${path} ${body?.endpoint || ""}`, { cause: error }); }
  const status = Number(output.slice(0, 3));
  const data = JSON.parse(output.slice(4));
  assert.equal(status, expected, data.message || `${path}: ${status}`);
  return data;
}

function predict(endpoint, params, method) {
  return request("/api/v1/predict/native", { endpoint, params, method }).Result;
}

const { result } = request("/api/v1/charts/calculate", natal);
assert.ok(result.chart.objects.some(star => star.id === "Sun" && Number.isFinite(star.lon)));
assert.ok(request("/api/v1/pc/operations", { version: 1, operation: "astro.chart", params: flat }).response.Result.chart);
const localPcClock = request("/api/v1/pc/operations", { version: 1, operation: "calendar.jdn-num",
  params: { date: "2000/01/01", time: "12:00:00", zone: "+00:00" } });
assert.equal(localPcClock.receivedAt, "2026-11-24T14:29:00+00:00");
for (const kind of ["ziwei", "qizhengkin", "qimen", "taiyi", "chart3d"]) {
  assert.ok(request("/api/v1/charts/calculate", { ...natal, kind }).result);
}
assert.ok(request("/api/v1/charts/calculate/bazi", { ...natal, kind: "bazi" }).result.bazi.fourColumns);
assert.ok(predict("india/chart", flat).chart);
assert.equal(predict("liuyao/pan", { yaos: [1, 1, 1, 1, 1, 1], dayGan: "甲" }).gua_name, "乾为天");
assert.ok(predict("astro_predictive_native", { ...flat, pdProjection: "ptolemy" }, "primary_direction").pd.length > 0);
assert.ok(predict("astro_predictive_native", flat, "chartdetails"));
const dice = request("/api/v1/predict/dice", {
  date: "1990-01-01", time: "12:00:00", zone: "+08:00", lat: "31n14", lon: "121e28", hsys: 0, zodiacal: 0,
  planet: "Moon", sign: "Scorpio", house: 2,
});
assert.ok(dice.diceChart.chart.objects.some(star => star.id === "Moon" && star.sign === "Scorpio"));
const casts = Array.from({ length: 6 }, () => predict("lingqijing/pan", { seedMode: "random" }));
for (const { seed } of casts) assert.match(seed, /^tr1-[a-f0-9]+$/);
assert.ok(new Set(casts.map(cast => cast.seed)).size > 1);
assert.deepEqual(predict("lingqijing/pan", { seed: casts[0].seed }), casts[0]);
assert.equal(request("/api/v1/charts/calculate", {}, 400).code, "INVALID_INPUT");
assert.equal(request("/api/v1/predict/native", { endpoint: "missing" }, 501).code, "BROWSER_CALCULATION_NOT_AVAILABLE");

const { resultMeta, requestId, contractVersion } = request("/api/v1/calculate", {
  ...natal, clientRequestId: "browser-smoke", mode: "sync",
});
assert.equal(requestId, "browser-smoke");
assert.equal(contractVersion, 1);
assert.equal(resultMeta.mode, "full");
assert.equal(resultMeta.returnedBytes, resultMeta.totalBytes);

const season = predict("jieqi/season-real-swiss", {
  year: 2026, term: "春分", zone: "+08:00",
  latitude: params.latitude, longitude: params.longitude, include3d: false,
});
assert.ok(season.result.chart.objects.some(star => star.id === "Sun"));
assert.ok(predict("nongli/time", flat));
assert.ok(predict("reference/java/germany/midpoint", flat));
assert.ok(predict("common/gong12", { gz: "甲" }).gong12);

// Raw chart and prediction routes have distinct Java and Python envelopes.
const referenceBirth = { date: "1990-01-01", time: "12:00:00", zone: "+08:00",
  lat: "39n54", lon: "116e24", hsys: 0, zodiacal: 0, ad: 1 };
const sourceNatal = predict("reference/java/chart", { ...referenceBirth, gender: true });
assert.equal(sourceNatal.chart.objects.find(({ id }) => id === "Sun").sign, "Capricorn");
assert.ok(sourceNatal.chart.nongli);
assert.equal(sourceNatal.params.pdSyncRev, "pd_method_sync_v30");
const divisionBirth = { ...referenceBirth, date: "1987/03/15", hsys: 3 };
const chart13 = predict("reference/java/chart13", divisionBirth).chart;
const chart12 = predict("reference/python/chart12", divisionBirth).chart;
for (const chart of [chart13, chart12]) {
  assert.equal(chart.houses.length, 12);
  assert.equal(chart.objects.length, 31);
}
assert.equal(chart13.objects.find(({ id }) => id === "Moon").sign, "Taurus");
assert.equal(chart12.objects.find(({ id }) => id === "Moon").sign, "Aries");
const sourceDice = predict("reference/python/predict/dice", { ...referenceBirth, hsys: 2,
  planet: "Moon", sign: "Scorpio", house: 8, orbScale: 0.7, houseCuspAdvance: 3 });
assert.equal(sourceDice.house, 8);
assert.equal(sourceDice.diceChart.chart.objects.find(({ id }) => id === "Moon").sign, "Scorpio");
const { hsys: _hsys, ...diceWithoutHouses } = referenceBirth;
const rawDice = { ...diceWithoutHouses, planet: "Moon", sign: "Scorpio", house: 8 };
assert.deepEqual(predict("reference/python/predict/dice", rawDice), { err: "param error" });
assert.equal(predict("reference/java/predict/dice", rawDice).diceChart.chart.objects.find(({ id }) => id === "Moon").sign, "Scorpio");
const persian = predict("reference/java/predict/persianchart", {
  ...referenceBirth, date: "1990/05/18", time: "10:00:00", lat: "31n38", lon: "118e27", hsys: 1,
  datetime: "2020/05/18 10:00:00", rateKey: "periodic", direction: "converse", persianYear: "solar",
});
assert.equal(persian.rateKey, "periodic");
assert.equal(persian.direction, "converse");
assert.equal(persian.chart.objects.find(({ id }) => id === "Sun").sign, "Libra");

const acgEvent = { kind: "newmoon", direction: "next", fromDate: "0044/03/15", ad: -1, zone: "+08:00" };
const acgJavaEvent = predict("reference/java/location/acgevent", acgEvent);
assert.deepEqual(acgJavaEvent, {
  kind: "newmoon", jd: 1737205.634104, date: "0044/03/18", time: "03:13:07", zone: "+00:00",
});
assert.deepEqual(predict("reference/python/location/acgevent", acgEvent), {
  kind: "newmoon", jd: 1705430.698218, date: "-0044/03/20", time: "12:45:26", zone: "+08:00",
});
assert.deepEqual(predict("location/acgevent", acgEvent), acgJavaEvent);
const acgPoint = predict("reference/java/location/acgpoint", { ...referenceBirth, clickLat: 39.9, clickLon: 116.4 });
assert.equal(acgPoint.hsys, "W");
assert.equal(acgPoint.cusps[0], 0);
// Original Windows /location/acg fixture acg/family-ls-rhumb.
const rhumbSun = predict("reference/python/location/acg", {
  date: "1900/01/01", time: "00:00:00", zone: "+00:00", lat: "39n54", lon: "116e24", lsMode: "rhumb",
}).planets.Sun.lines.ls;
assert.deepEqual(rhumbSun[58], { lat: -11.788168775777566, lon: -160.6550688822594 });
assert.deepEqual(rhumbSun[65], { lat: -23.45969075740476, lon: -142.29930111564352 });
const termYear = predict("jieqi/python/year", { year: "2024", zone: "+08:00", lat: "39n54", lon: "116e28", jieqis: ["立春"] });
assert.equal(termYear.charts["立春"].params.pdSyncRev, "pd_method_sync_v30");

const corpus = await loadElectionReferenceCases();
const smokeCases = corpus.filter(({ id }) => [
  "/complete-catalogue",
  "/source-default-options",
  "/edge_span_too_large",
  "/span_over",
  "/span-one-second-too-large",
].some(suffix => id.endsWith(suffix)));
assert.equal(smokeCases.length, 12);
const scanCases = allScans
  ? corpus
  : [...smokeCases, corpus.find(({ id }) => id === "electionscan-scan/historical-type-signed-bce")];

for (const { id, endpoint, requestText, decodedText, httpStatus } of scanCases) {
  const params = JSON.parse(requestText);
  const expected = JSON.parse(decodedText);
  assert.deepEqual(request("/api/v1/predict/native", {
    endpoint: `reference/python${endpoint}`, params,
  }, httpStatus), expected, id);
}

const qizhengLeaf = { type: "combust", params: { body: "日", mode: "fu" } };
const nestedQizheng = depth => Array.from({ length: depth })
  .reduce(tree => ({ type: "all", conditions: [tree] }), qizhengLeaf);
const qizhengRange = {
  startDate: "2000-01-01", startTime: "12:00:00", endDate: "2000-01-02", endTime: "12:00:00",
  t: "2000-01-01 13:00", zone: "+00:00", gpsLat: 31.2, gpsLon: 121.5, su28Mode: 3,
};
// Checked against Horosa v3.15.0's Python scan and explain on the same inputs.
for (const conditions of [nestedQizheng(33), { type: "all", conditions: Array(129).fill(qizhengLeaf) }]) {
  assert.deepEqual(predict("qizhengelectionscan/scan", { ...qizhengRange, conditions }), {
    intervals: [{ start: "2000-01-01 12:00", end: "2000-01-02 12:00", pick: "2000-01-01 12:01" }],
    truncated: false, stats: { evalPoints: 49, suMode: 3 },
  });
  assert.equal(predict("qizhengelectionscan/explain", { ...qizhengRange, conditions }).tree.pass, true);
}
assert.equal(request("/api/v1/predict/native", {
  endpoint: "qizhengelectionscan/scan", params: { ...qizhengRange, conditions: nestedQizheng(64) },
}, 400).code, "INVALID_INPUT");

assert.ok([...historicalFiles].some(name => /^semo(?:m|_)(?:00|06|12)\.se1$/.test(name)), "historical scans must use the matching Swiss ephemeris file");

const catalogPath = process.env.XUANYU_BROWSER_WEB_SOURCE ?? new URL("../../web/src/platform/tauriBridge.ts", import.meta.url);
const bridgeSource = await readFile(catalogPath, "utf8");
const endpoints = webTechniqueEndpoints(bridgeSource);
assert.ok(endpoints.size >= 140, "expected the complete Web technique RPC allowlist");
for (const endpoint of endpoints) {
  // Empty parameters test reachability with authentic validation. Some
  // legacy reference endpoints use HTTP 500 and their own ResultCode.
  const input = endpoint === "astroextra/ephemeris"
    ? { ...flat, startDate: "2026-01-01", endDate: "2026-01-02" }
    : endpoint === "astroextra/progressions"
      ? { ...flat, targetDate: "2026-01-02", targetTime: "12:00:00" }
      : {};
  const output = core.request(JSON.stringify({ path: "/api/v1/predict/native", body: { endpoint, params: input } }));
  const [status, ...payload] = output.split("\n");
  const data = JSON.parse(payload.join("\n"));
  assert.notEqual(status, "501", endpoint);
  assert.notEqual(data.code, "ENGINE_ERROR", endpoint);
}
console.log(`Browser WASM charts, predictions, random casts, ${formula.passed} formula responses, ${scanCases.length} election responses and ${endpoints.size} technique routes passed`);
if (calculation) {
  console.log(JSON.stringify({ ...calculation.evidence, formulaResponses: formula.passed,
    formulaReferenceRevision: formula.referenceRevision, electionCases: scanCases.length, routeCount: endpoints.size }));
}
