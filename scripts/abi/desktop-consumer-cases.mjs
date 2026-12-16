import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { isAbsolute, join, relative, resolve } from "node:path";
import { isDeepStrictEqual } from "node:util";
import { gzipSync, gunzipSync } from "node:zlib";
import { compareFinalResponse, comparePcOperationResponse } from "../reference-test-workflow/adapters/reference-final.mjs";
import { desktopOriginalPanelCases, desktopPanelKinds, loadDesktopOriginalPanels } from "./desktop-original-panels.mjs";

const sha = data => createHash("sha256").update(data).digest("hex");
const contractKinds = new Set(["taiyi", "shaozi", "tieban", "fendjing", "beiji", "nanji", "chunzi", "jinkou",
  "wuzhao", "qizhengkin", "chart3d", "ziwei"]);
const civilCase = id => /\/(?:fixed-default-options|input-b\d+(?:[-/].*)?|leap-last-second)$/.test(id);
const record = value => value !== null && typeof value === "object" && !Array.isArray(value);
const seasonRecording = {
  path: "rust/xuanyu-contract/test-data/desktop-fenzhi-season-original.json.gz",
  sha256: "d5c57151238119aa0d628dc6b0cf13366d6dc5ba5991376443a7cd88bf655cd9",
};
const seasonRecordingV316 = {
  path: "rust/xuanyu-contract/test-data/desktop-fenzhi-season-v316-original.json.gz",
  sha256: "6094f77c6814664a7eee43b2f6aed91af26b1715399a29f6c79b9a2fa9f78a6a",
};
const seasonV316Revision = "3c71f9d45a8d393ee18bfb9a300a5547b1f06b99";
const v316RawDivisionalInputs = new Map([
  ["chart12/latitude-out-of-range", "Original LatInput clamps the degree to 90"],
  ["chart12/longitude-out-of-range", "Original LonInput clamps the degree to 180"],
  ["chart12/coordinate-lists", "Original location controls emit DMS strings"],
  ["chart12/year-zero", "Original year picker starts at 1 and has an independent era selector"],
  ["chart12/unknown-keys", "Original fieldsToParams emits a fixed list of flattened fields"],
  ["chart12/zodiacal-type-0", "Original zodiac control emits numeric 0 or 1"],
  ["chart12/ad-type-1", "Original era control emits numeric 1 or -1"],
]);
const v316RawPanelInputs = new Map([
  ["progressions/default", "Original progressions panel supplies a target date and time"],
  ["progressions/boundary", "Original progressions panel supplies a target date and time"],
  ["relocation/invalid", "Original relocation panel uses a valid natal date and paired destination coordinates"],
  ["zhufang/invalid", "Original Zhufang date control emits a formatted date and time"],
  ["xianqin-pan/invalid-civil-date", "Original Xianqin panel parses the selected civil calendar date before requesting it"],
]);

// These map the public commands used by tauriBridge and the technique panels.
// Each source endpoint supplies the independent result for that command.
const routes = [
  ...["beiji", "chunzi", "fendjing", "geomancy", "jingjue", "jinkou", "nanji", "shaozi", "shenyishu", "taiyi",
    "wangji", "qizhengkin", "taixuan", "tieban", "wuzhao"].map(kind => ({
    kind, source: "python-direct", endpoint: "/" + kind + (kind === "geomancy" ? "/reading" : "/pan"),
    command: contractKinds.has(kind) ? "calculate_contract_chart" : "calculate_chart", select: civilCase,
    referencePointer: "/Result", candidatePointer: "/result",
  })),
  { kind: "shusuan", source: "python-direct", endpoint: "/shaozi/pan", command: "calculate_chart",
    select: civilCase, referencePointer: "/Result", candidatePointer: "/result" },
  { kind: "ziwei", source: "java-direct", endpoint: "/ziwei/birth", command: "calculate_contract_chart",
    referencePointer: "/Result", candidatePointer: "/result" },
  { kind: "chart3d", source: "python-direct", endpoint: "/chart3d/state", command: "calculate_contract_chart",
    select: id => /\/(?:default|nondefault)$/.test(id), referencePointer: "", candidatePointer: "/result" },
  ...["natal", "pc-astro-natal"].map(kind => ({ kind, source: "python-direct", endpoint: "/", command: "calculate_chart",
    select: id => id.startsWith("chart/original/astrology-old-input-to-java/"), referencePointer: "", candidatePointer: "/result" })),
  { kind: "india", source: "python-direct", endpoint: "/india/chart", command: "calculate_chart",
    select: id => id === "india-chart/source-default-options-fixed-transit", referencePointer: "", candidatePointer: "/result" },
  ...[["astrology", "/chart", "astro.chart"], ["analysis", "/astroextra/analysis", "astro.analysis"],
    ["germany", "/germany/midpoint", "astro.germany"], ["calendar", "/jdn/date", "calendar.jdn-date"]].map(([kind, endpoint, operation]) => ({
      kind, source: "java-direct", endpoint, operation, command: "pc_operation",
      referencePointer: "", candidatePointer: "/response",
    })),
  ...[
    ["dongya", id => id === "chart/default"],
    ["suzhan", id => id.startsWith("chart/doubingSu28-type-")],
  ].map(([kind, select]) => ({
    kind, source: "java-direct", endpoint: "/chart", operation: "astro.chart", command: "pc_operation",
    referencePointer: "", candidatePointer: "/response", scope: "shared-natal-input", archivable: false, select,
  })),
  { kind: "calendar", source: "python-direct", endpoint: "/jdn/num", operation: "calendar.jdn-num",
    command: "pc_operation", referencePointer: "", candidatePointer: "/response/Result" },
  ...[["solararc", "solar_arc"], ["planetaryarc", "planetary_arc"], ["profection", "profection"],
    ["solarreturn", "solar_lunar_return"], ["lunarreturn", "solar_lunar_return"]].map(([kind, method]) => ({
    kind, method, source: "python-direct", endpoint: "/predict/" + kind, byDate: true,
    command: "astro_predictive_native", referencePointer: "", candidatePointer: "",
  })),
  ...[["harmonic", "harmonic"], ["draconic", "draconic"], ["relocation", "relocation"],
    ["secondary", "progressions"], ["zhufang", "zhufang"], ["babylon", "babylontables"]]
    .map(([kind, method]) => ({ kind, source: "python-direct", endpoint: "/astroextra/" + method, method,
      command: "astro_predictive_native", referencePointer: "", candidatePointer: "" })),
  ...[["qimen", "/qimen/pan", "qimen/pan", "/Result"], ["xianqin", "/xianqin/pan", "mingother/xianqin/main", "/Result"],
    ["acg", "/location/acgpoint", "location/acgpoint", ""],
    ["planetarium", "/planetarium/state", "planetarium/state", ""]]
    .map(([kind, endpoint, nativeEndpoint, referencePointer]) => ({
      kind, source: "python-direct", endpoint, nativeEndpoint, command: "universal_backend_rpc",
      referencePointer, candidatePointer: "/Result",
    })),
  { kind: "acg", source: "java-direct", endpoint: "/location/acgevent", nativeEndpoint: "location/acgevent",
    command: "universal_backend_rpc", referencePointer: "/Result", candidatePointer: "/Result" },
  { kind: "acg", source: "java-direct", endpoint: "/location/acg", nativeEndpoint: "location/acg",
    command: "universal_backend_rpc", referencePointer: "/Result", candidatePointer: "/Result",
    select: id => /^acg\/source-00[1-5]$/.test(id) },
  { kind: "fenzhi", source: "java-direct", endpoint: "/jieqi/year", nativeEndpoint: "jieqi/year",
    command: "universal_backend_rpc", referencePointer: "/Result", candidatePointer: "/Result" },
  { kind: "cetian-yiyu", source: "python-direct", endpoint: "/cetian/pan", nativeEndpoint: "mingother/cetian/full-chart",
    command: "universal_backend_rpc", referencePointer: "/Result/cetian", candidatePointer: "/Result",
    scope: "natal-core", select: id => /\/(source-requested-classic|source-(?:corrected|legacy)-leap-month|source-(?:kentang|book)-[\w-]+)$/.test(id) },
  { kind: "zodiacalrelease", source: "java-direct", endpoint: "/predict/zr", nativeEndpoint: "predict/zr",
    command: "universal_backend_rpc", referencePointer: "/Result", candidatePointer: "/Result",
    scope: "source-protocol", select: id => id.includes("/backend-predictive-protocol-python-original.json/") },
  ...["electionscan", "indiaelectionscan", "qizhengelectionscan"].flatMap(family =>
    ["conditiontypes", "scan", "explain"].map(action => ({
      kind: "zeri", source: "python-direct", endpoint: "/" + family + "/" + action,
      nativeEndpoint: (family === "qizhengelectionscan" ? "qizheng/election" : family) + "/" + action,
      command: "universal_backend_rpc", referencePointer: "/Result", candidatePointer: "/Result",
      // The full reference-compatibility set also runs through the raw source
      // command. Use its canonical non-error inputs at the panel route here.
      select: id => /\/(?:complete-catalogue|source-default-options)$/.test(id),
    }))),
  ...["common/gong12", "common/gong12gods"].map(nativeEndpoint => ({ kind: "auxiliary-gong12", source: "java-direct",
    endpoint: "/" + nativeEndpoint, nativeEndpoint, command: "universal_backend_rpc", referencePointer: "/Result", candidatePointer: "/Result" })),
];
const pcRelativeRoutes = ["composite", "synastry"].map(kind => ({
  kind, source: "java-direct", endpoint: "/modern/relative", operation: "astro.relative", command: "pc_operation",
  referencePointer: "", candidatePointer: "/response", archivable: false,
  select: id => id.endsWith("/fixture-" + kind),
}));
const projectedDerivedRoutes = [
  ["dwadasamsa", "chart12", "/chart12", "/chart/antiscias"],
  ...["harmonic", "draconic", "relocation", "neroman", "jayprofection", "transformchart"]
    .map(method => [method, method, "/astroextra/" + method, "/chart/chart/antiscias"]),
].map(([kind, method, endpoint, referencePointer]) => ({
  kind, method, endpoint, source: "python-direct", command: "astro_predictive_native",
  scope: "derived-chart-antiscias", archivable: false, referencePointer, candidatePointer: "/chart/chart/antiscias",
}));
export const desktopRouteKinds = () => [...new Set([...routes.map(row => row.kind), ...desktopPanelKinds()])].sort();

export function isPartialDesktopObservation(row) {
  return Boolean((row.scope && row.scope !== "full-complete") || row.projection?.candidateFields);
}

async function readWorkbenchContract(root) {
  const require = createRequire(join(root, "web/package.json"));
  const { build } = createRequire(require.resolve("vite"))("esbuild");
  const result = await build({ stdin: { resolveDir: join(root, "web/src/platform"),
    contents: 'export {sanitizeCalculateBody} from "./calculateContractParams"; export {KIND_CAPABILITIES} from "./nativeCapabilities";' +
      'export {nativeEndpoint as tarotEndpoint} from "../renderers/tarot/starqueNativeContract";' },
    bundle: true, format: "cjs", platform: "node", write: false, logLevel: "silent" });
  const module = { exports: {} };
  new Function("module", "exports", "require", result.outputFiles[0].text)(module, module.exports, require);
  return module.exports;
}

function readPinned(root, name, digest) {
  const file = resolve(root, name);
  const part = relative(root, file);
  assert.ok(part && !isAbsolute(part) && !part.startsWith(".."), "Reference input outside workspace");
  const raw = readFileSync(file);
  assert.equal(sha(raw), digest, "Changed reference input " + name);
  return JSON.parse(name.endsWith(".gz") ? gunzipSync(raw) : raw);
}

function coordinate(value, axis) {
  if (typeof value === "number") return value;
  const match = typeof value === "string" && value.match(/^(\d+)([ewns])(\d+)(?::([\d.]+))?$/i);
  if (!match) return value;
  const direction = match[2].toLowerCase();
  assert.ok((axis === "latitude" ? "ns" : "ew").includes(direction), "Invalid recorded coordinate");
  return ("sw".includes(direction) ? -1 : 1) * (+match[1] + +match[3] / 60 + Number(match[4] || 0) / 3600);
}

function nativeArgs(route, input, sanitize) {
  if (route.command === "pc_operation") return { request: { version: 1, operation: route.operation, params: input } };
  if (route.byDate) {
    const [targetDate, targetTime = "00:00:00"] = input.datetime.trim().split(/\s+/);
    const params = { ...input, targetDate, targetTime };
    if (route.method === "solar_lunar_return") {
      params.returnType = route.kind === "solarreturn" ? "solar" : "lunar";
      params.returnLat = input.dirLat ?? input.lat;
      params.returnLon = input.dirLon ?? input.lon;
      params.returnZone = input.dirZone ?? input.zone;
    }
    return { method: route.method, params };
  }
  if (route.command === "astro_predictive_native") return { method: route.method, params: input };
  if (route.command === "universal_backend_rpc") {
    // The Xianqin caller sends only its civil birth and optional lunar fields.
    // Other properties used by the raw Python recorder are not IPC arguments.
    if (route.kind === "cetian-yiyu") {
      const { date, time, zone, latitude, longitude, location, gender, method } = input;
      const payload = { date, time, zone, latitude, longitude, location_name: location ?? "",
        gender: gender === "female" ? "女" : "男", method };
      for (const [source, native] of [["lunarMode", "lunar_mode"], ["starOrder", "star_order"], ["shenGongMode", "shen_gong_mode"],
        ["daxianMode", "daxian_mode"], ["brightnessSchool", "brightness_school"],
        ["showBrightness", "showBrightness"], ["palaceNameMode", "palaceNameMode"]]) {
        if (Object.hasOwn(input, source)) payload[native] = input[source];
      }
      return { endpoint: route.nativeEndpoint, payload };
    }
    const payload = route.kind === "xianqin" ? Object.fromEntries(Object.entries(input).filter(([key]) =>
      ["date", "time", "zone", "gender", "calendarMode", "lunarYear", "lunarMonth", "lunarDay"].includes(key))) : input;
    return { endpoint: route.nativeEndpoint, payload };
  }
  // These Python handlers read options at the root. Nested options sent to the
  // source were ignored there and cannot be promoted to active workbench inputs.
  const { options: _nested, ...flat } = input;
  if (["natal", "pc-astro-natal", "india"].includes(route.kind)) {
    if (typeof flat.gender === "boolean") flat.gender = flat.gender ? "male" : "female";
    return { kind: route.kind, name: "WebView IPC", params: flat };
  }
  const options = { ...flat };
  for (const key of ["after23NewDay", "lateZiHourUseNextDay"]) {
    if ([0, 1].includes(flat[key])) options[key] = Boolean(flat[key]);
  }
  const params = { ...flat, latitude: coordinate(flat.lat ?? flat.latitude, "latitude"),
    longitude: coordinate(flat.lon ?? flat.longitude, "longitude"), options };
  // JSON Boolean is the Java Ziwei request representation. The workbench's
  // strict chart contract uses the equivalent explicit profile selection.
  if (route.kind === "ziwei" && typeof params.gender === "boolean") params.gender = params.gender ? "male" : "female";
  if (route.kind === "taiyi") params.gender = [false, 0, "0", "女", "female", "Female"].includes(flat.sex) ? "female" : "male";
  if (route.kind === "chart3d") params.gender ??= "male";
  const body = sanitize({ kind: route.kind, name: "WebView IPC", params });
  return route.kind === "shusuan" ? { ...body, kind: "shusuan" } : body;
}

export function desktopTargetProjectionArgs({ targetProjection, targetProjectionSha256 } = {}) {
  if (targetProjection === undefined && targetProjectionSha256 === undefined) return [];
  assert.ok(typeof targetProjection === "string" && targetProjection.length &&
    typeof targetProjectionSha256 === "string" && /^[0-9a-f]{64}$/.test(targetProjectionSha256),
  "Supply both the target projection path and SHA-256");
  return ["--target-projection", targetProjection, "--target-projection-sha256", targetProjectionSha256];
}

export function verifyDesktopReferenceIdentity(report, plan) {
  for (const key of ["referenceRoot", "referenceRevision", "referenceCheckout", "coverageSha256",
    "targetProjectionSha256", "unrecapturedOriginalCompositions", "outsideOriginalPanelInputs"]) {
    assert.deepStrictEqual(report[key], plan[key], "Desktop reference identity differs: " + key);
  }
}

export async function loadDesktopConsumerPlan(root,
  { predictiveSource = "python-direct", signedPredictiveNatal = false, pcRelative = false, planetariumJava = false,
    targetProjection, targetProjectionSha256 } = {}) {
  assert.ok(["java-direct", "python-direct"].includes(predictiveSource));
  assert.ok(!signedPredictiveNatal || predictiveSource === "java-direct");
  const release = JSON.parse(readFileSync(join(root, "scripts/audit/manifests/backend-active-release.json")));
  const targetArgs = desktopTargetProjectionArgs({ targetProjection, targetProjectionSha256 });
  const prepared = JSON.parse(execFileSync("python", ["-X", "utf8", "-B", "scripts/audit/replay-active-techniques.py",
    "--prepare-only", ...targetArgs], { cwd: root, encoding: "utf8", timeout: 180000, windowsHide: true }));
  const revision = targetArgs.length ? prepared.referenceRevision : release.referenceRevision;
  assert.match(revision, /^[0-9a-f]{40}$/);
  assert.equal(prepared.referenceRevision, revision);
  assert.equal(prepared.targetProjectionSha256, targetProjectionSha256);
  const referenceCheckout = prepared.referenceCheckout;
  assert.ok(referenceCheckout?.sourceRoot && referenceCheckout.referenceRevision === revision,
    "The designated reference checkout is required for desktop comparisons");
  if (!targetArgs.length) assert.equal(prepared.coverageSha256, release.techniqueReplay.effectiveInputSha256.coverage);
  const { entries } = readPinned(root, prepared.coverage, prepared.coverageSha256);
  const { sanitizeCalculateBody, KIND_CAPABILITIES, tarotEndpoint } = await readWorkbenchContract(root);
  const nativeKinds = KIND_CAPABILITIES.filter(row => row.nativeBuild || row.nativeEntry === "panel" ||
    (row.nativeEntry === "client" && row.endpoint)).map(row => row.kind);
  const additionalRoutes = [...(pcRelative ? pcRelativeRoutes : []), ...(targetArgs.length ? projectedDerivedRoutes : [])];
  const registered = [...new Set([...nativeKinds, ...desktopRouteKinds(), ...additionalRoutes.map(row => row.kind)])].sort()
    .map(kind => "runtime:" + kind + "/tauri");
  const sources = new Map();
  const outsideOriginalPanelInputs = new Map(signedPredictiveNatal ? [] : [["bazi/clock-overflow",
    { kind: "bazi", caseId: "clock-overflow", time: "24:00:00",
      reason: "Original DateTimeSelector.genHour offers 0–23; buildLocalBaziResult rejects hour 24" }]]);
  const referenceRoutes = [];
  for (const registeredRoute of [...routes, ...additionalRoutes]) {
    let route = registeredRoute;
    if ((predictiveSource === "java-direct" || targetArgs.length) && route.byDate) {
      route = { ...route, source: "java-direct", referencePointer: "/Result" };
    }
    if ((planetariumJava || targetArgs.length) && route.kind === "planetarium") {
      route = { ...route, source: "java-direct", candidatePointer: "" };
    }
    if (targetArgs.length && route.kind === "babylon") {
      route = { ...route, source: "java-direct", command: "universal_backend_rpc",
        nativeEndpoint: route.endpoint.slice(1), referencePointer: "/Result", candidatePointer: "/Result" };
    }
    const matches = entries.filter(entry => route.source === entry.referenceKind && route.endpoint === entry.referenceEndpoint);
    assert.equal(matches.length, 1, "Active reference route " + route.endpoint);
    const entry = matches[0];
    const registration = { targetId: "runtime:" + route.kind + "/tauri", sourceId: entry.sourceId,
      endpoint: route.endpoint, command: route.command, ...(route.scope && { scope: route.scope }),
      recorded: entry.cases.length, selected: 0 };
    referenceRoutes.push(registration);
    for (const item of entry.cases) {
      if (route.select && !route.select(item.id)) continue;
      if (revision === seasonV316Revision) {
        const reason = route.kind === "dwadasamsa" ? v316RawDivisionalInputs.get(item.id) : v316RawPanelInputs.get(item.id);
        if (reason) {
          outsideOriginalPanelInputs.set(entry.sourceId + "/" + item.id,
            { kind: route.kind, caseId: item.id, sourceId: entry.sourceId, reason });
          continue;
        }
      }
      registration.selected++;
      const ref = item.recording;
      if (!sources.has(ref.path)) sources.set(ref.path, { path: ref.path, sha256: ref.sha256, rows: [] });
      const shard = sources.get(ref.path);
      assert.equal(shard.sha256, ref.sha256);
      shard.rows.push({ route, sourceId: entry.sourceId, item });
    }
  }
  const checkout = execFileSync("git", ["-C", referenceCheckout.sourceRoot, "rev-parse", "--show-toplevel"],
    { encoding: "utf8", windowsHide: true }).trim();
  const panels = await loadDesktopOriginalPanels(root, referenceCheckout.sourceRoot);
  return { root, sources, panels, referenceRoutes, sanitize: sanitizeCalculateBody, tarotEndpoint, registered, predictiveSource,
    referenceCheckout, referenceRoot: resolve(checkout), signedPredictiveNatal,
    referenceRevision: revision, coverageSha256: prepared.coverageSha256,
    ...(targetArgs.length && { targetProjectionSha256,
      targetProjectionWitnesses: readPinned(root, targetProjection, targetProjectionSha256).sourceReportSha256,
      unrecapturedOriginalCompositions: signedPredictiveNatal || revision === seasonV316Revision
        ? [] : ["fenzhi/season-composition"],
      outsideOriginalPanelInputs: [...outsideOriginalPanelInputs.values()] }) };
}

export async function loadDesktopOrderedSequence(plan, sequence) {
  const { loadOrderedConsumerPlan, verifyOrderedConsumerSource, orderedReferenceRow } =
    await import("../audit/lib/technique-consumer-sequences.mjs");
  const { readReferenceShard, referenceRow } = await import("../audit/lib/technique-consumer-cases.mjs");
  const ordered = loadOrderedConsumerPlan({ lane: "browser", sequence });
  const observations = verifyOrderedConsumerSource(sequence, ordered.sequenceIdentity);
  const shards = new Map();
  const kinds = { "/chart": "astrology", "/": "astrology", "/astroextra/analysis": "analysis",
    "/qizhengelection/pan": "qizheng", "/astroextra/babylontables": "babylon" };
  const samples = ordered.cases.map(item => {
    const { recording, sequenceIndex } = item;
    if (!shards.has(recording.path)) {
      shards.set(recording.path, readReferenceShard(recording.path, recording.sha256, plan.referenceCheckout.sourceRoot));
    }
    const archived = referenceRow(shards.get(recording.path), item);
    const row = orderedReferenceRow(item, archived, observations);
    const input = JSON.parse(row.requestText);
    const ordinaryChart = item.referenceEndpoint === "/chart";
    const command = ordinaryChart ? "pc_operation" : "universal_backend_rpc";
    const args = ordinaryChart ? { request: { version: 1, operation: "astro.chart", params: input } } :
      { endpoint: item.sequenceRow.route, payload: input };
    const kind = kinds[item.referenceEndpoint];
    assert.ok(kind && row.httpStatus === 200);
    const targetId = "runtime:" + kind + "/tauri";
    return { info: { id: sequence + "/" + sequenceIndex + "/" + item.sequenceRow.caseId,
      targetId, sourceId: item.sourceId, referenceCaseId: item.sequenceRow.caseId, command,
      requestSha256: sha(JSON.stringify(args)), referenceSha256: row.decodedSha256,
      referenceRequestSha256: row.requestSha256, recording,
      projection: { referencePointer: item.comparison.referencePointer,
        candidatePointer: ordinaryChart ? "/response" : item.comparison.candidatePointer } }, args, row };
  });
  return { name: sequence, identity: ordered.sequenceIdentity, inputs: ordered.inputs, samples };
}

function* desktopFenzhiSeasonCases(plan) {
  const current = plan.referenceRevision === seasonV316Revision;
  const fixture = current ? seasonRecordingV316 : seasonRecording;
  const { meta, cases } = readPinned(plan.root, fixture.path, fixture.sha256);
  assert.equal(meta.referenceRevision, plan.referenceRevision);
  assert.equal(resolve(meta.referenceRoot), resolve(plan.referenceCheckout.sourceRoot));
  assert.equal(cases.length, current ? 6 : 3);
  if (current) {
    assert.equal(meta.sourceReportSha256.length, 2);
    assert.equal(new Set(meta.sourceReportSha256).size, 2);
    assert.equal(meta.reportSha256, meta.sourceReportSha256[0]);
    assert.ok(meta.sourceReportSha256.every(hash => /^[a-f0-9]{64}$/.test(hash)));
    const order = new Map();
    for (const { originals } of cases) for (const original of originals) {
      order.set(original.requestSha256, [original.endpoint, original.requestSha256]);
    }
    assert.deepStrictEqual([...order.values()], meta.captureOrder);
  }
  const targetId = "runtime:fenzhi/tauri";
  for (const { id, sourceInputs, originals, termAnchor, originalChart } of cases) {
    assert.deepStrictEqual(originals.map(({ kind, endpoint }) => [kind, endpoint]),
      [[current ? "java-direct" : "python-direct", "/jieqi/year"], ["java-direct", "/chart"]]);
    for (const original of originals) {
      assert.equal(original.httpStatus, 200);
      assert.equal(sha(original.requestText), original.requestSha256);
      assert.equal(sha(original.decodedText), original.decodedSha256);
      assert.equal(sha(Buffer.from(original.rawBodyBase64, "base64")), original.rawBodySha256);
    }
    const [year, chart] = originals;
    const yearReply = JSON.parse(year.decodedText);
    const yearResult = current ? yearReply.Result : yearReply;
    const term = yearResult.jieqi24.find(row => row.jieqi === sourceInputs.term);
    const request = JSON.parse(chart.requestText);
    assert.equal(term.time, request.date.replaceAll("/", "-") + " " + request.time);
    const chartReply = JSON.parse(chart.decodedText);
    assert.equal(chartReply.ResultCode, 0);
    if (current) {
      assert.equal(yearReply.ResultCode, 0);
      assert.deepStrictEqual(term, termAnchor);
      const yearRequest = JSON.parse(year.requestText);
      assert.equal(Number(yearRequest.year), sourceInputs.year);
      assert.ok(isDeepStrictEqual(originalChart, JSON.parse(JSON.stringify({ ...chartReply.Result, params: {
        ...chartReply.Result.params, ...request, birth: term.time, year: yearRequest.year,
      } }))), `Original frontend chart composition differs for ${id}`);
    }
    const args = { endpoint: "jieqi/season-real-swiss", payload: sourceInputs };
    yield { info: { id: targetId + "/" + id, targetId, referenceCaseId: id,
      sourceId: `composed:${current ? "java" : "python"}/jieqi/year+java/chart`, command: "universal_backend_rpc", scope: "season-composition",
      recording: { type: "recorded-original-composition", ...fixture, caseId: id,
        runId: meta.runId, reportSha256: meta.reportSha256, sourceTermSha256: year.decodedSha256 },
      requestSha256: sha(JSON.stringify(args)), referenceSha256: chart.decodedSha256,
      referenceRequestSha256: chart.requestSha256, expectedSourceJd: term.jdn,
      projection: { referencePointer: "/Result", candidatePointer: "/Result/result" } }, args, row: chart };
  }
}

export function* desktopConsumerCases(plan, selectedTargets = null) {
  for (const shard of plan.sources.values()) {
    const rows = selectedTargets ? shard.rows.filter(({ route }) => selectedTargets.includes("runtime:" + route.kind + "/tauri")) : shard.rows;
    if (!rows.length) continue;
    const source = readPinned(plan.root, shard.path, shard.sha256);
    const meta = source.meta;
    assert.equal(meta.referenceRevision, plan.referenceRevision);
    assert.equal(resolve(meta.referenceRoot), resolve(plan.referenceCheckout.sourceRoot));
    assert.ok(meta.complete && meta.sourceUnchanged && meta.runtimeUnchanged && meta.inputsUnchanged && meta.faults === 0);
    if (plan.targetProjectionSha256) {
      assert.deepStrictEqual(meta.orderedSourceReports, plan.targetProjectionWitnesses, "Desktop reference witnesses differ");
      assert.equal(meta.diagnostic, undefined, "Provisional recording cannot be used for desktop comparisons");
    }
    for (const { route, sourceId, item } of rows) {
      const row = source.cases[item.recording.index];
      const sourceIdentity = plan.targetProjectionSha256
        ? row?.id === sourceId + "::" + item.id && row.requestSha256 === item.formalRequestSha256 &&
          sha(Buffer.from(row.rawBodyBase64, "base64")) === row.rawBodySha256
        : row?.caseId === item.id && row.sourceId === sourceId;
      assert.ok(row && row.id === item.recording.id && sourceIdentity &&
        row.endpoint === route.endpoint && meta.source === route.source && sha(row.requestText) === row.requestSha256 &&
        sha(row.decodedText) === row.decodedSha256, "Desktop recording identity " + item.id);
      const input = JSON.parse(row.requestText), result = JSON.parse(row.decodedText);
      // Error handling on the raw service and the workbench is a different
      // contract. These registrations specifically cover complete result values.
      if (!record(input) || result == null || row.httpStatus !== 200 || result.err || result.Result?.err ||
          (Object.hasOwn(result, "ResultCode") && result.ResultCode !== 0)) continue;
      if (route.byDate && (!record(result) || typeof input.datetime !== "string" || !input.datetime.trim())) continue;
      if (plan.signedPredictiveNatal && (!["solarreturn", "lunarreturn"].includes(route.kind) ||
          item.id !== route.kind + "/bce-era")) continue;
      if (route.operation === "calendar.jdn-date" && (!Number.isFinite(input.jdn) ||
          Object.keys(input).some(key => !["jdn", "zone"].includes(key)) ||
          (input.zone != null && !/^[+-]\d{2}:\d{2}$/.test(input.zone)))) continue;
      const args = nativeArgs(route, input, plan.sanitize);
      if (plan.signedPredictiveNatal) {
        assert.equal(input.ad, -1);
        assert.match(input.date, /^\d{4}\/\d{2}\/\d{2}$/);
        // The mounted return panel forwards the signed birth date emitted by
        // buildVerifiedAstroRadix, with a separately selected target moment.
        args.params.date = "-" + input.date;
      }
      const basis = route.nativeEndpoint === "common/gong12" ? input["干支"] : undefined;
      let extensions = typeof basis === "string" ? {
        "/gong12/basis": plan.panels.gong12.ganTongZi[basis] ?? basis,
      } : undefined;
      if (route.kind === "solarreturn" && route.source === "java-direct" && !Object.hasOwn(result.Result, "pos")) {
        // A solar return at the birth location omits this convenience field in
        // Java. The native snapshot exports it, using the effective coordinates.
        const { lat, lon } = result.Result.dirParams;
        assert.ok(lat !== null && lat !== "" && lon !== null && lon !== "");
        const position = { lat: Number(coordinate(lat, "latitude")), lon: Number(coordinate(lon, "longitude")) };
        assert.ok(Number.isFinite(position.lat) && Number.isFinite(position.lon));
        extensions = { "/pos": position };
      }
      const sourceInputs = route.kind === "xianqin" && result.Result?.capabilities?.inputs;
      const extraInput = Array.isArray(sourceInputs) && !sourceInputs.includes("zone") ?
        { path: "/capabilities/inputs", field: "zone", after: "time" } : undefined;
      const targetId = "runtime:" + route.kind + "/tauri";
      const id = targetId + "/" + (route.operation ?? route.method ?? route.nativeEndpoint ?? route.command) + "/" +
        (route.scope === "derived-chart-antiscias" ? "antiscias/" : "") + item.id;
      yield { info: { id, targetId, sourceId, referenceCaseId: item.id, command: route.command,
        ...(route.scope && { scope: route.scope }), ...(route.archivable === false && { archivable: false }),
        requestSha256: sha(JSON.stringify(args)), referenceSha256: row.decodedSha256,
        referenceRequestSha256: row.requestSha256, recording: item.recording,
        ...(plan.targetProjectionSha256 && { recordingRevision: meta.referenceRevision }),
        projection: { referencePointer: route.referencePointer, candidatePointer: route.candidatePointer,
          ...(plan.signedPredictiveNatal && { natalDateForm: "signed" }),
          ...(extensions && { extensionChecks: { sha256: sha(JSON.stringify(extensions)), paths: Object.keys(extensions) } }),
          ...(extraInput && { extraInput }),
          ...(route.kind === "planetarium" && { excludedPointers: item.comparison.excludedPointers }) } },
        args, row, extensions };
    }
  }
  if (!plan.signedPredictiveNatal) {
    if ((!selectedTargets || selectedTargets.includes("runtime:fenzhi/tauri")) &&
        !plan.unrecapturedOriginalCompositions?.includes("fenzhi/season-composition")) yield* desktopFenzhiSeasonCases(plan);
    if (!selectedTargets || desktopPanelKinds().some(kind => selectedTargets.includes("runtime:" + kind + "/tauri"))) {
      for (const sample of desktopOriginalPanelCases(plan)) {
        if (!selectedTargets || selectedTargets.includes(sample.info.targetId)) yield sample;
      }
    }
  }
}

function compareDesktopExtensions(candidate, expected, extensions) {
  const differences = [];
  for (const [path, value] of Object.entries(extensions)) {
    const segments = path.slice(1).split("/");
    const key = segments.pop();
    const getParent = object => segments.reduce((current, part) => current?.[part], object);
    if (Object.hasOwn(getParent(expected) ?? {}, key)) {
      // Once the Windows reference returns this key, the complete-result
      // comparison below owns it.
      continue;
    }
    const parent = getParent(candidate);
    if (!parent || !Object.hasOwn(parent, key)) {
      differences.push({ path, reason: "Missing native compatibility field" });
      continue;
    }
    const checks = compareFinalResponse({
      reference: { httpStatus: 200, decodedText: JSON.stringify(value) },
      candidate: { httpStatus: 200, decodedText: JSON.stringify(parent[key]) },
    }).differences;
    differences.push(...checks.map(check => ({ ...check, path: path + check.path })));
    delete parent[key];
  }
  return differences;
}

export function compareDesktopConsumer({ info, args, row, extensions }, reply) {
  if (reply?.resolved !== true) return [{ path: "", reason: "WebView IPC rejected", actual: String(reply?.value).slice(0, 500) }];
  const candidate = { httpStatus: 200, decodedText: JSON.stringify(reply.value) };
  // Both workbenches read JavaScript values. Retain the original wire digests
  // in the observation, then compare the exact values after browser decoding.
  const originalValue = JSON.parse(row.decodedText);
  const reference = { ...row, decodedText: JSON.stringify(originalValue) };
  if (info.command === "pc_operation") {
    reference.request = { bodyText: JSON.stringify(JSON.parse(row.requestText)) };
    if (info.projection.candidatePointer === "/response/Result") {
      reference.decodedText = JSON.stringify({ ResultCode: 0, Result: originalValue });
    }
    return comparePcOperationResponse({ reference, candidate, mapping: { operation: args.request.operation,
      coreVersion: "xuanyu-rust-pc-0.3" } }).differences;
  }
  const { referencePointer, candidatePointer } = info.projection;
  const excludedPointers = info.projection.excludedPointers ?? [];
  if (info.scope === "derived-chart-antiscias") {
    assert.equal(candidatePointer, "/chart/chart/antiscias");
    assert.ok(["/chart/antiscias", "/chart/chart/antiscias"].includes(referencePointer));
    const expected = (referencePointer === "/chart/antiscias" ? originalValue.chart : originalValue.chart?.chart)?.antiscias;
    const actual = reply.value?.chart?.chart?.antiscias;
    const valid = value => record(value) && Array.isArray(value.antiscia) && Array.isArray(value.cantiscia);
    assert.ok(valid(expected), "Original derived chart is missing its complete antiscias table");
    if (!valid(actual)) return [{ path: candidatePointer, reason: "Native derived chart is missing its complete antiscias table" }];
    return compareFinalResponse({
      reference: { httpStatus: 200, decodedText: JSON.stringify(expected) },
      candidate: { httpStatus: 200, decodedText: JSON.stringify(actual) },
    }).differences.map(issue => ({ ...issue, path: candidatePointer + issue.path }));
  }
  if (candidatePointer.startsWith("/Result") && reply.value?.ResultCode !== 0) {
    return [{ path: "/ResultCode", reason: "Native calculation did not succeed", actual: reply.value?.ResultCode }];
  }
  if (info.scope === "season-composition") {
    if (reply.value.Result?.sourceJD !== info.expectedSourceJd) {
      return [{ path: "/Result/sourceJD", reason: "Native seasonal chart uses a different source term",
        expected: info.expectedSourceJd, actual: reply.value.Result?.sourceJD }];
    }
    return compareFinalResponse({ reference, candidate: { ...candidate,
      decodedText: JSON.stringify({ Result: reply.value.Result.result }) },
      comparison: { mode: "full-json", referencePointer: "/Result", candidatePointer: "/Result", excludedPointers: [] } }).differences;
  }
  if (info.scope === "report-preview") {
    return compareFinalResponse({ reference, candidate: { ...candidate,
      decodedText: JSON.stringify(reply.value.Result?.reportPreview) } }).differences;
  }
  if (excludedPointers.length) {
    assert.equal(info.targetId, "runtime:planetarium/tauri");
    const javaEnvelope = candidatePointer === "";
    const timing = javaEnvelope ? "/Result/meta/timingMs/total" : "/meta/timingMs/total";
    assert.deepStrictEqual(excludedPointers, [timing]);
    for (const value of [javaEnvelope ? originalValue.Result : originalValue, reply.value?.Result]) {
      if (!Number.isFinite(value?.meta?.timingMs?.total) || value.meta.timingMs.total < 0) {
        return [{ path: timing, reason: "Missing nonnegative elapsed time" }];
      }
    }
  }
  if (info.targetId === "runtime:lingqijing/tauri") {
    if (reply.value?.ResultCode !== 0 || typeof reply.value.Result?.source !== "string" || !reply.value.Result.source.trim()) {
      return [{ path: "/Result/source", reason: "Missing native reading attribution" }];
    }
    const { source: _source, ...reading } = reply.value.Result;
    return compareFinalResponse({ reference, candidate: { ...candidate, decodedText: JSON.stringify(reading) } }).differences;
  }
  if (candidatePointer === "/Result/value") {
    const envelope = reply.value;
    if (envelope?.ResultCode !== 0 || envelope.Result?.operation !== args.payload.params.operation ||
        !Object.hasOwn(envelope.Result, "value")) return [{ path: "/Result", reason: "Incomplete Dading envelope" }];
    return compareFinalResponse({ reference, candidate: { ...candidate, decodedText: JSON.stringify(envelope.Result.value) } }).differences;
  }
  if (info.projection.candidateFields) {
    const projected = Object.fromEntries(Object.entries(info.projection.candidateFields).map(([key, pointer]) =>
      [key, pointer.slice(1).split("/").reduce((value, field) => value?.[field], reply.value.Result)]));
    return compareFinalResponse({ reference, candidate: { ...candidate, decodedText: JSON.stringify(projected) } }).differences;
  }
  if (info.scope === "natal-core") {
    const core = reply.value.Result;
    if (core?.coreChartAvailable !== true) return [{ path: "/Result/coreChartAvailable", reason: "Missing native Cetian natal chart" }];
    const expected = originalValue.Result.cetian;
    const result = Object.fromEntries(Object.keys(expected).map(key => [key, core[key]]));
    return compareFinalResponse({ reference: { ...reference, decodedText: JSON.stringify(expected) },
      candidate: { ...candidate, decodedText: JSON.stringify(result) } }).differences;
  }
  const comparison = { mode: "full-json", referencePointer, candidatePointer, excludedPointers, numericPolicy: "exact" };
  const differences = [];
  if (info.projection.extraInput) {
    const { path, field, after } = info.projection.extraInput;
    assert.deepStrictEqual([info.targetId, path, field, after],
      ["runtime:xianqin/tauri", "/capabilities/inputs", "zone", "time"]);
    const original = originalValue.Result.capabilities.inputs;
    const index = original.indexOf(after) + 1;
    assert.ok(index > 0 && !original.includes(field));
    const expected = [...original.slice(0, index), field, ...original.slice(index)];
    const actual = reply.value?.Result?.capabilities?.inputs;
    if (!isDeepStrictEqual(actual, expected)) {
      differences.push({ path, reason: "Native Xianqin time-zone input list differs", expected, actual });
    }
    // Retain the source scope separately after verifying the full extended list.
    reference.decodedText = JSON.stringify({ ...originalValue,
      Result: { ...originalValue.Result, capabilities: { ...originalValue.Result.capabilities, inputs: expected } } });
  }
  if (extensions) {
    const resultKey = candidatePointer.slice(1);
    const result = structuredClone(resultKey ? reply.value?.[resultKey] : reply.value);
    const expected = referencePointer === "/Result" ? originalValue.Result : originalValue;
    differences.push(...compareDesktopExtensions(result, expected, extensions));
    candidate.decodedText = JSON.stringify(resultKey ? { ...reply.value, [resultKey]: result } : result);
  }
  differences.push(...compareFinalResponse({ reference, candidate, comparison }).differences);
  if (candidatePointer === "/result") {
    const value = reply.value;
    try {
      assert.equal(value.kind, args.kind === "shusuan" ? "shaozi" : args.kind);
      assert.equal(value.name, args.name);
      assert.deepStrictEqual(value.params, chartOutputParams(args.params));
      assert.ok(typeof value.coreVersion === "string" && value.coreVersion.length && Number.isFinite(Date.parse(value.calculatedAt)));
    } catch (error) { differences.push({ path: "/$envelope", reason: error.message.slice(0, 350) }); }
  }
  return differences;
}

export function desktopConsumerObservation(sample, reply) {
  const bytes = Buffer.from(JSON.stringify(reply));
  const differences = compareDesktopConsumer(sample, reply);
  return { ...sample.info, replySha256: sha(bytes), replyGzipBase64: gzipSync(bytes, { level: 1 }).toString("base64"),
    status: differences.length ? "failed" : "passed", differenceCount: differences.length, differences: differences.slice(0, 6) };
}

export function desktopConsumerCoverage(plan, observed) {
  const tested = new Set(observed.map(row => row.targetId));
  const failed = new Set(observed.filter(row => row.status === "failed").map(row => row.targetId));
  const projectedByTarget = new Map();
  for (const row of observed) {
    if (row.projection.candidateFields || row.scope) {
      projectedByTarget.set(row.targetId, { targetId: row.targetId, scope: row.scope ?? "selected-fields",
        candidatePointer: row.projection.candidatePointer, ...(row.projection.candidateFields && { candidateFields: row.projection.candidateFields }) });
    }
  }
  const referenceRoutes = plan.referenceRoutes.map(registration => {
    const calls = observed.filter(row => row.targetId === registration.targetId && row.sourceId === registration.sourceId &&
      row.scope === registration.scope);
    return { ...registration, compared: calls.length, notCompared: registration.recorded - calls.length };
  });
  return { registered: plan.registered, tested: [...tested].sort(), partial: [...failed].sort(),
    projected: [...projectedByTarget.values()], referenceRoutes,
    missing: plan.registered.filter(id => !tested.has(id)).map(targetId => ({
      targetId, reason: "No designated-reference input and final-result mapping for this native entry" })) };
}

export function validateDesktopObservation(sample, actual) {
  for (const [key, value] of Object.entries(sample.info)) assert.deepStrictEqual(actual[key], value);
  const bytes = gunzipSync(Buffer.from(actual.replyGzipBase64, "base64"));
  assert.equal(sha(bytes), actual.replySha256, "Native reply digest");
  const reply = JSON.parse(bytes);
  const differences = compareDesktopConsumer(sample, reply);
  assert.equal(actual.status, differences.length ? "failed" : "passed");
  assert.equal(actual.differenceCount, differences.length);
  assert.deepStrictEqual(actual.differences, differences.slice(0, 6));
  return reply;
}

export function validateDesktopObservations(plan, observed, archives, selectedTargets = null) {
  const seen = new Set(), archiveKinds = new Set();
  let index = 0;
  let archiveIndex = 0;
  for (const sample of desktopConsumerCases(plan, selectedTargets)) {
    const actual = observed[index++];
    assert.ok(actual && !seen.has(actual.id), "Missing or duplicate desktop observation");
    const initial = validateDesktopObservation(sample, actual);
    seen.add(actual.id);
    if (isArchivableSample(sample) && !archiveKinds.has(actual.targetId)) {
      archiveKinds.add(actual.targetId);
      const archive = archives[archiveIndex++];
      assert.equal(archive?.id, "archive/recalculate/" + actual.id);
      assert.equal(archive.targetId, actual.targetId);
      assert.equal(archive.sourceId, actual.sourceId);
      assert.equal(archive.referenceCaseId, actual.referenceCaseId);
      assert.equal(archive.referenceSha256, actual.referenceSha256);
      const data = archiveReplayData(archive);
      if (archive.status === "passed") {
        const { created, restored, args, reply } = data;
        assert.deepStrictEqual(created, restored);
        assert.equal(created.status, 200);
        assert.ok(typeof created.data.id === "string" && created.data.id.length > 0);
        assert.deepStrictEqual(created.data.chart, savedChart(sample, initial.value));
        assert.deepStrictEqual(args, archiveCalculation(sample, restored.data.chart));
        assert.deepStrictEqual(args, expectedArchiveArgs(sample));
        assert.deepStrictEqual(compareDesktopConsumer(sample, reply), []);
      } else assert.ok(archive.status === "failed" && archive.issue);
    }
  }
  assert.ok(index && index === observed.length, "Desktop observation count differs from the current registration");
  assert.equal(archiveIndex, archives.length, "Desktop archive observation count");
  assert.ok(archiveIndex || selectedTargets, "Missing desktop archive observations");
  return desktopConsumerCoverage(plan, observed);
}

export function isArchivableSample(sample) {
  return sample.info.archivable !== false && ["calculate_chart", "calculate_contract_chart", "pc_operation"].includes(sample.info.command);
}

function archiveCalculation(sample, chart) {
  if (sample.info.command === "pc_operation") {
    return { request: { version: 1, operation: chart.operation, params: chart.params } };
  }
  return { kind: chart.kind, name: chart.name, params: chart.params };
}

function chartOutputParams(params) {
  // Pre-v1 profile input may describe sex with a Boolean or number. The
  // native chart command returns canonical text for storage and recomputation.
  const { gender } = params;
  return typeof gender === "boolean" || typeof gender === "number" ?
    { ...params, gender: gender ? "male" : "female" } : params;
}

function expectedArchiveArgs(sample) {
  if (sample.info.command === "pc_operation") return sample.args;
  return { ...sample.args, params: chartOutputParams(sample.args.params) };
}

function savedChart({ info, args }, value) {
  if (info.command !== "pc_operation") return { ...value, kind: args.kind };
  return { kind: info.targetId.slice(8, -6), name: "WebView IPC", params: value.input,
    result: value.response.Result, coreVersion: value.coreVersion, calculatedAt: value.receivedAt,
    calculationFormat: "pc-v1", operation: value.operation };
}

function archiveReplayData(archive) {
  const raw = gunzipSync(Buffer.from(archive.replayGzipBase64, "base64"));
  assert.equal(sha(raw), archive.replaySha256, "Desktop archive replay digest");
  return JSON.parse(raw);
}

export async function recalculateDesktopArchive(sample, initial, invoke) {
  const { info } = sample;
  const archive = { id: "archive/recalculate/" + info.id, sourceId: info.sourceId, referenceCaseId: info.referenceCaseId,
    targetId: info.targetId, referenceSha256: info.referenceSha256 };
  const data = {};
  try {
    assert.ok(initial.resolved && initial.value, "Cannot archive a rejected calculation");
    const chart = savedChart(sample, initial.value);
    const storage = async (method, path, body) => {
      const result = await invoke("local_storage_request", { method, path, ...(body && { body }) });
      assert.equal(result.resolved, true, "Native archive request rejected");
      assert.equal(result.value?.status, 200, "Native archive status");
      return result.value;
    };
    data.created = await storage("POST", "/archives", { chart });
    assert.match(data.created.data.id, /^[0-9a-f-]{36}$/);
    data.restored = await storage("GET", "/archives/" + data.created.data.id);
    assert.deepStrictEqual(data.restored, data.created);
    assert.deepStrictEqual(data.restored.data.chart, chart);
    data.args = archiveCalculation(sample, data.restored.data.chart);
    assert.deepStrictEqual(data.args, expectedArchiveArgs(sample));
    data.reply = await invoke(info.command, data.args);
    const differences = compareDesktopConsumer(sample, data.reply);
    assert.equal(differences.length, 0, "Recalculated archive differs at " + differences[0]?.path);
    archive.status = "passed";
  } catch (error) {
    archive.status = "failed";
    archive.issue = error.message.slice(0, 700);
  }
  const bytes = Buffer.from(JSON.stringify(data));
  return { ...archive, replaySha256: sha(bytes), replayGzipBase64: gzipSync(bytes, { level: 1 }).toString("base64") };
}
