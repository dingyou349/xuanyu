import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { runInNewContext } from "node:vm";
import { browserCalculationBuild, readPackagedCalculation } from "../../web/scripts/browser-calculation.mjs";
import { loadWasmCore } from "../../web/src/platform/wasmCore.ts";
import { EPHEMERIS_DIR_ENV, loadEphemerisFiles, loadExtendedEphemeris } from "./ephemeris-files.mjs";
import { loadElectionReferenceCases } from "./election-reference-cases.mjs";

const { values } = parseArgs({ options: { "all-scans": { type: "boolean" }, "release-root": { type: "string" } } });
const allScans = values["all-scans"];
const releaseRoot = values["release-root"];
if (releaseRoot !== undefined && !releaseRoot.trim()) throw new Error("--release-root requires a Web release directory");
if (releaseRoot && Object.keys(process.env).some(name =>
  ["CARGO_TARGET_DIR", EPHEMERIS_DIR_ENV, "HOROSA_BROWSER_WEB_SOURCE"].includes(name.toUpperCase()) && process.env[name])) {
  throw new Error("--release-root requires the repository build, ephemeris and route catalogue paths");
}
const repo = fileURLToPath(new URL("../../", import.meta.url));
const calculation = releaseRoot
  ? await readPackagedCalculation(releaseRoot, browserCalculationBuild(repo, { HOROSA_BROWSER_CALCULATION: "1" }).assets)
  : undefined;
const wasmPath = resolve(process.env.CARGO_TARGET_DIR || "target", "wasm32-unknown-unknown/abi/horosa_core_abi.wasm");
const wasm = calculation?.wasm ?? await readFile(wasmPath);
let historical;
const historicalFiles = new Set();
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
});
for (const file of calculation?.ephemeris ?? loadEphemerisFiles().files) core.addEphemeris(file.name, file.bytes);
core.setNow("2026-11-24T22:29:00+08:00");

const params = { date: "1990-05-18", time: "10:00:00", zone: "+08:00", latitude: 30.25, longitude: 120.16666666667, gender: "male" };
const flat = { ...params, lat: "30n15", lon: "120e10", birth: "1990-05-18 10:00:00" };
const natal = { kind: "astrology", name: "Browser smoke", params };

function request(path, body, expected = 200) {
  const output = core.request(JSON.stringify({ path, body }));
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
assert.ok([...historicalFiles].some(name => /^semo(?:m|_)(?:00|06|12)\.se1$/.test(name)), "historical scans must use the matching Swiss ephemeris file");

const catalogPath = process.env.HOROSA_BROWSER_WEB_SOURCE ?? new URL("../../web/src/platform/tauriBridge.ts", import.meta.url);
const bridgeSource = await readFile(catalogPath, "utf8");
const endpoints = new Set();
for (const catalog of ["WEB_REFERENCE_TECHNIQUE_ENDPOINTS", "WEB_PREDICTIVE_ENDPOINTS"]) {
  const list = bridgeSource.split(`const ${catalog} = new Set([`)[1]?.split("]);")[0];
  assert.ok(list, catalog);
  const entries = runInNewContext(`Array.from(new Set([${list}]))`, {}, { timeout: 100 });
  for (const entry of entries) endpoints.add(entry.replace(/^\/+/, ""));
}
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
console.log(`Browser WASM charts, predictions, random casts, ${scanCases.length} election responses and ${endpoints.size} technique routes passed`);
if (calculation) {
  console.log(JSON.stringify({ ...calculation.evidence, electionCases: scanCases.length, routeCount: endpoints.size }));
}
