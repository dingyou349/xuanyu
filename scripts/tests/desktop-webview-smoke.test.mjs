import assert from "node:assert/strict";
import { test } from "node:test";

const port = 18196;
const hostPid = 318;
const id = "0123456789ABCDEF";
const target = {
  type: "page",
  id,
  url: "http://tauri.localhost/index.html?native_shell=123ab-318",
  webSocketDebuggerUrl: "ws://127.0.0.1:18196/devtools/page/" + id,
};

test("desktop probe accepts only the owned Tauri page and its loopback socket", async () => {
  const { selectDesktopPage } = await import("../abi/smoke-desktop.mjs");
  assert.equal(selectDesktopPage([target], port, hostPid), target.webSocketDebuggerUrl);
  assert.equal(selectDesktopPage([{ ...target, url: target.url + "#home" }], port, hostPid), target.webSocketDebuggerUrl);
  for (const changed of [
    { url: "https://xuanyu.app/app/?native_shell=123ab-318" },
    { url: "http://tauri.localhost/index.html?native_shell=123ab-319" },
    { webSocketDebuggerUrl: "ws://127.0.0.1:18197/devtools/page/" + id },
    { webSocketDebuggerUrl: target.webSocketDebuggerUrl.replace("127.0.0.1", "example.invalid") },
    { webSocketDebuggerUrl: target.webSocketDebuggerUrl + "?extra=1" },
    { webSocketDebuggerUrl: target.webSocketDebuggerUrl.replace(id, "OTHER") },
  ]) assert.throws(() => selectDesktopPage([{ ...target, ...changed }], port, hostPid), /WebView/);
  assert.throws(() => selectDesktopPage([target, { ...target }], port, hostPid), /WebView/);
});

test("desktop probe requires a WebView2 child and exclusively loopback listeners", async () => {
  const { verifyDesktopIdentity } = await import("../abi/smoke-desktop.mjs");
  const executable = "C:\\workspace\\xuanyu\\target\\debug\\xuanyu.exe";
  const sha256 = "a".repeat(64);
  const host = { pid: hostPid, parentPid: 111, path: executable, sha256, startTicks: "639027000000000000" };
  const browser = { pid: 319, parentPid: hostPid, path: "C:\\Program Files (x86)\\Microsoft\\EdgeWebView\\Application\\150.0.4078.48\\msedgewebview2.exe",
    startTicks: "639027000000001000", microsoftSigned: true };
  const observation = { host, browser, listeners: [{ address: "127.0.0.1", port, pid: browser.pid }] };
  assert.doesNotThrow(() => verifyDesktopIdentity(observation, { supervisorPid: 111, executable, sha256, port }));
  for (const changed of [
    { browser: { ...browser, parentPid: 999 } },
    { browser: { ...browser, microsoftSigned: false } },
    { host: { ...host, sha256: "b".repeat(64) } },
    { listeners: [{ address: "0.0.0.0", port, pid: browser.pid }] },
    { listeners: [{ address: "127.0.0.1", port, pid: 999 }] },
  ]) assert.throws(() => verifyDesktopIdentity({ ...observation, ...changed }, { supervisorPid: 111, executable, sha256, port }), /WebView/);
});

test("browser and native smoke reuse the full verified election corpus", async () => {
  const { loadElectionReferenceCases } = await import("../abi/election-reference-cases.mjs");
  const cases = await loadElectionReferenceCases();
  assert.equal(cases.length, 741);
  assert.equal(new Set(cases.map(row => row.id)).size, 741);
  assert.ok(cases.some(row => row.id === "electionscan-scan/historical-type-signed-bce"));
  assert.ok(cases.some(row => row.id === "electionscan-scan/source-payload-null" && row.requestText === "null"));
});

test("desktop teardown waits for transient port use but fails on persistent use or other errors", async () => {
  const { waitForDesktopPortRelease } = await import("../abi/smoke-desktop.mjs");
  const inUse = Object.assign(Error("port still busy"), { code: "EADDRINUSE" });
  const denied = Object.assign(Error("probe denied"), { code: "EINVAL" });
  let elapsed = 0, attempts = 0;
  const time = { now: () => elapsed, pause: async ms => { elapsed += ms; }, timeoutMs: 500 };
  await waitForDesktopPortRelease(async () => { if (++attempts < 3) throw inUse; }, time);
  assert.equal(attempts, 3);
  await assert.rejects(waitForDesktopPortRelease(async () => { throw inUse; }, time), /port still busy/);
  const afterTimeout = elapsed;
  await assert.rejects(waitForDesktopPortRelease(async () => { throw denied; }, time), /probe denied/);
  assert.equal(elapsed, afterTimeout);
});

test("the local desktop gate rejects aggregate counts without observed IPC calls", async () => {
  const { validateDesktopResult } = await import("../reference-test-workflow/adapters/desktop-webview.mjs");
  const { desktopReplaySchema, desktopReplayCount } = await import("../abi/smoke-desktop.mjs");
  const sha256 = "a".repeat(64);
  const webRelease = "c".repeat(24);
  await assert.rejects(validateDesktopResult({ schema: desktopReplaySchema, sha256, webRelease,
    expectedWebRelease: webRelease, ok: true, passed: desktopReplayCount, failed: 0,
    required: desktopReplayCount, cleanupConfirmed: true }, sha256), /证据|WebView/);
});

test("the Windows gate requires explicit opt-in and complete matching proof", async () => {
  const { runDesktopWebviewGate } = await import("../reference-test-workflow/adapters/desktop-webview.mjs");
  assert.equal((await runDesktopWebviewGate({})).status, "blocked");
});

test("the whole desktop gate only accepts Java predictive scope for a local build", async () => {
  const { runDesktopWebviewGate } = await import("../reference-test-workflow/adapters/desktop-webview.mjs");
  await assert.rejects(runDesktopWebviewGate({ predictiveSource: "java-direct" }));
  await assert.rejects(runDesktopWebviewGate({ localBuild: true, predictiveSource: "unknown" }));
  const eligible = await runDesktopWebviewGate({ localBuild: true, predictiveSource: "java-direct" });
  assert.equal(eligible.status, "blocked");
  assert.match(eligible.reason, /SHA-256/);
});

test("desktop target projection requires both pins and a new local report", async () => {
  const { desktopTargetProjectionArgs, verifyDesktopReferenceIdentity } = await import("../abi/desktop-consumer-cases.mjs");
  const targetProjection = "target/audit/comparison.json";
  const targetProjectionSha256 = "b".repeat(64);
  const options = { targetProjection, targetProjectionSha256 };
  assert.deepEqual(desktopTargetProjectionArgs(), []);
  assert.deepEqual(desktopTargetProjectionArgs(options),
    ["--target-projection", targetProjection, "--target-projection-sha256", targetProjectionSha256]);
  for (const invalid of [{ targetProjection }, { targetProjectionSha256 }, { ...options, targetProjectionSha256: "bad" }]) {
    assert.throws(() => desktopTargetProjectionArgs(invalid), /projection/i);
  }
  const { parseDesktopSmokeArgs } = await import("../abi/smoke-desktop.mjs");
  const flags = desktopTargetProjectionArgs(options);
  assert.throws(() => parseDesktopSmokeArgs(flags), /local build/i);
  assert.throws(() => parseDesktopSmokeArgs(["--local-build", ...flags]), /new report/i);
  assert.throws(() => parseDesktopSmokeArgs(["--local-build", "--report", "report.json", "--sequence", "legacy", ...flags]), /ordered/i);
  assert.equal(parseDesktopSmokeArgs(["--local-build", "--report", "report.json", ...flags])["target-projection"], targetProjection);
  assert.equal(parseDesktopSmokeArgs(["--local-build", "--plan-only", ...flags])["target-projection"], targetProjection);
  assert.throws(() => parseDesktopSmokeArgs(["--consumer-only", "--local-build", "--report", "report.json", ...flags]), /selected kinds/);
  assert.equal(parseDesktopSmokeArgs(["--consumer-only", "--local-build", "--report", "report.json", "--kind", "dwadasamsa",
    ...flags])["consumer-only"], true);
  const identity = { referenceRoot: "source", referenceRevision: "3".repeat(40),
    referenceCheckout: { referenceRevision: "3".repeat(40) }, coverageSha256: "c".repeat(64),
    targetProjectionSha256, unrecapturedOriginalCompositions: ["fenzhi/season-composition"] };
  assert.doesNotThrow(() => verifyDesktopReferenceIdentity(identity, identity));
  assert.throws(() => verifyDesktopReferenceIdentity({ ...identity, targetProjectionSha256: undefined }, identity));
  assert.throws(() => verifyDesktopReferenceIdentity({ ...identity, unrecapturedOriginalCompositions: [] }, identity));
});

test("ordinal coverage separates nested derived fields from complete observation of the same original route", async () => {
  const { desktopConsumerCoverage } = await import("../abi/desktop-consumer-cases.mjs");
  const targetId = "runtime:harmonic/tauri", sourceId = "source", scope = "derived-chart-antiscias";
  const route = { targetId, sourceId, recorded: 5 };
  const complete = { targetId, sourceId, projection: {} };
  const projected = { ...complete, scope, projection: { candidatePointer: "/chart/chart/antiscias" } };
  const coverage = desktopConsumerCoverage({ registered: [targetId], referenceRoutes: [route, { ...route, scope }] },
    [complete, projected, projected]);
  assert.deepEqual(coverage.referenceRoutes.map(({ compared, notCompared }) => [compared, notCompared]), [[1, 4], [2, 3]]);
  assert.deepEqual(coverage.projected, [{ targetId, scope, candidatePointer: "/chart/chart/antiscias" }]);
});

test("the optional native Dianji sequence binds the registered chapter and exact image bytes", async () => {
  const { desktopDianjiOperations, parseDesktopSmokeArgs } = await import("../abi/smoke-desktop.mjs");
  const file = "--dianji-fixture", path = "fixture.json", pin = "--dianji-fixture-sha256", digest = "a".repeat(64);
  assert.throws(() => parseDesktopSmokeArgs(["--local-build", "--report", "report.json", file, path]), /Dianji fixture pins/);
  assert.equal(parseDesktopSmokeArgs(["--local-build", "--report", "report.json", file, path, pin, digest])[file.slice(2)], path);
  assert.throws(() => parseDesktopSmokeArgs(["--local-build", "--report", "report.json", "--dianji-only"]), /fixture-scoped/);
  assert.throws(() => parseDesktopSmokeArgs(["--local-build", "--report", "report.json", "--dianji-only", file, path, pin, digest,
    "--kind", "dwadasamsa"]), /fixture-scoped/);
  const image = { book: "book", img: "12345678.png", mime: "image/png", data: Buffer.from([0, 255]),
    referenceRegistry: { idx: 3, blockIndex: 1, title: "原图" } };
  const operations = desktopDianjiOperations(image);
  assert.deepEqual(operations.map(([action]) => action),
    ["chapter", "figures_status", "figure", "figure_put", "figure_put", "figures_status", "figure",
      "figures_remove", "figures_status", "figure"]);
  assert.deepEqual(operations[0][1], { id: "book", idx: 3, layer: "reading" });
  assert.deepEqual(operations[0][2]({ blocks: [null, { k: "f", img: image.img, t: "原图" }] }), operations[0][3]);
  assert.equal(operations[3][1].data, image.data.toString("base64"));
  assert.deepEqual(operations[6][3], { mime: image.mime, data: image.data.toString("base64") });
  assert.equal(operations[7][3].removed, 1);
  assert.deepEqual(operations[1][3], operations[8][3]);
});

test("desktop compares the exact nested antiscia tables without changing the full-response comparator", async () => {
  const { compareDesktopConsumer } = await import("../abi/desktop-consumer-cases.mjs");
  const antiscias = { antiscia: [["Sun", "Moon", 0.25]], cantiscia: [["Moon", "Mars", 0]] };
  const sample = {
    info: { scope: "derived-chart-antiscias", command: "astro_predictive_native",
      projection: { referencePointer: "/chart/antiscias", candidatePointer: "/chart/chart/antiscias" } },
    row: { httpStatus: 200, decodedText: JSON.stringify({ chart: { antiscias } }) },
  };
  const observed = { resolved: true, value: { chart: { chart: { antiscias }, nativeField: true } } };
  assert.deepEqual(compareDesktopConsumer(sample, observed), []);
  const mismatch = structuredClone(observed);
  mismatch.value.chart.chart.antiscias.antiscia[0][2] += 1e-6;
  assert.equal(compareDesktopConsumer(sample, mismatch)[0].path, "/chart/chart/antiscias/antiscia/0/2");
  delete mismatch.value.chart.chart.antiscias.cantiscia;
  assert.equal(compareDesktopConsumer(sample, mismatch)[0].path, "/chart/chart/antiscias");
});

test("desktop compares the whole original result and the PC request echoed by IPC", async () => {
  const { compareDesktopConsumer, desktopRouteKinds } = await import("../abi/desktop-consumer-cases.mjs");
  const args = { request: { version: 1, operation: "astro.germany", params: { date: "2000-01-01" } } };
  const expected = { ResultCode: 0, Result: { stars: [1, 2], speed: 0 } };
  const sample = { args, info: { command: "pc_operation", projection: { referencePointer: "", candidatePointer: "/response" } },
    row: { httpStatus: 200, requestText: JSON.stringify(args.request.params), decodedText: JSON.stringify(expected) } };
  const value = { version: 1, operation: args.request.operation, input: args.request.params,
    response: expected, coreVersion: "xuanyu-rust-pc-0.3", receivedAt: "2026-12-03T00:00:00Z" };
  assert.deepEqual(compareDesktopConsumer(sample, { resolved: true, value }), []);
  for (const changed of [{ input: {} }, { response: { ResultCode: 0, Result: { stars: [2, 1], speed: 0 } } },
    { response: { ResultCode: 0, Result: { stars: [1, 2] } } }, { receivedAt: "" }, { extra: 1 }]) {
    assert.ok(compareDesktopConsumer(sample, { resolved: true, value: { ...value, ...changed } }).length);
  }
  assert.ok(compareDesktopConsumer(sample, { resolved: false, value: "rejected" }).length);
  assert.ok(["germany", "guice", "zhengchuan"].every(kind => desktopRouteKinds().includes(kind)));
});

test("desktop compares a successful native ACG envelope to the Java result", async () => {
  const { compareDesktopConsumer } = await import("../abi/desktop-consumer-cases.mjs");
  const payload = { kind: "newmoon", direction: "next", fromDate: "0044/03/15", ad: 0, zone: "+08:00" };
  const result = { kind: "newmoon", jd: 1737205.634104, date: "0044/03/18", time: "03:13:07", zone: "+00:00" };
  const sample = {
    args: { endpoint: "location/acgevent", payload },
    info: { command: "universal_backend_rpc", projection: { referencePointer: "/Result", candidatePointer: "/Result" } },
    row: { httpStatus: 200, requestText: JSON.stringify(payload), decodedText: JSON.stringify({ ResultCode: 0, Result: result }) },
  };
  const value = { ResultCode: 0, Result: result, completeAcgAvailable: false };
  assert.deepEqual(compareDesktopConsumer(sample, { resolved: true, value }), []);
  assert.equal(compareDesktopConsumer(sample, { resolved: true, value: { ...value, ResultCode: -1 } })[0].path, "/ResultCode");
  const local = { ...value, Result: { ...result, zone: "+08:00" } };
  assert.ok(compareDesktopConsumer(sample, { resolved: true, value: local }).some(issue => issue.path.endsWith("/zone")));
});

test("desktop compares the entire Java Planetarium envelope except its measured duration", async () => {
  const { compareDesktopConsumer } = await import("../abi/desktop-consumer-cases.mjs");
  const value = { ResultCode: 0, Result: { meta: { timingMs: { total: 5 } }, sky: { bearing: 0.25 } } };
  const sample = { args: { endpoint: "planetarium/state" },
    info: { targetId: "runtime:planetarium/tauri", command: "universal_backend_rpc",
      projection: { referencePointer: "", candidatePointer: "", excludedPointers: ["/Result/meta/timingMs/total"] } },
    row: { httpStatus: 200, decodedText: JSON.stringify(value) } };
  const candidate = structuredClone(value);
  candidate.Result.meta.timingMs.total = 7;
  const compare = () => compareDesktopConsumer(sample, { resolved: true, value: candidate });
  assert.deepEqual(compare(), []);
  candidate.Result.sky.bearing = 0.25000000000000006;
  assert.deepEqual(compare().map(row => row.path), ["/Result/sky/bearing"]);
  candidate.Result.meta.timingMs.total = -1;
  assert.equal(compare()[0].path, "/Result/meta/timingMs/total");
});

test("desktop verifies the selected solar term before comparing the complete season chart", async () => {
  const { compareDesktopConsumer } = await import("../abi/desktop-consumer-cases.mjs");
  const result = { chart: { objects: [{ id: "Sun", lon: 5.684341886080802e-14 }] } };
  const info = { command: "universal_backend_rpc", scope: "season-composition", expectedSourceJd: 2461120.1152517926,
    projection: { referencePointer: "/Result", candidatePointer: "/Result/result" } };
  const row = { httpStatus: 200, requestText: "{}",
    decodedText: '{"ResultCode":0,"Result":{"chart":{"objects":[{"id":"Sun","lon":5.6843418860808015e-14}]}}}' };
  const sample = { info, row, args: {} };
  const observation = (sourceJD, value = result) => ({ resolved: true, value: { ResultCode: 0, Result: { sourceJD, result: value } } });
  assert.deepEqual(compareDesktopConsumer(sample, observation(info.expectedSourceJd)), []);
  assert.equal(compareDesktopConsumer(sample, observation(2461120))[0].path, "/Result/sourceJD");
  assert.ok(compareDesktopConsumer(sample, observation(info.expectedSourceJd, { chart: { objects: [] } })).length);
  const altered = { chart: { objects: [{ id: "Sun", lon: 5.684341886080803e-14 }] } };
  assert.equal(compareDesktopConsumer(sample, observation(info.expectedSourceJd, altered))[0].path, "/chart/objects/0/lon");
});

test("desktop behavior evidence retains the limits of projected results", async () => {
  const { isPartialDesktopObservation } = await import("../abi/desktop-consumer-cases.mjs");
  assert.equal(isPartialDesktopObservation({ projection: { candidatePointer: "/Result" } }), false);
  assert.equal(isPartialDesktopObservation({ scope: "full-complete" }), false);
  assert.equal(isPartialDesktopObservation({ scope: "shared-natal-input" }), true);
  assert.equal(isPartialDesktopObservation({ scope: "source-protocol" }), true);
  assert.equal(isPartialDesktopObservation({ projection: { candidateFields: { reading: "/reading" } } }), true);
});

test("desktop checks BaZi compatibility fields alongside every original field", async () => {
  const { compareDesktopConsumer } = await import("../abi/desktop-consumer-cases.mjs");
  const expected = { bazi: { fourColumns: { day: "庚午" }, direction: [{ mainDirect: "丁卯" }] } };
  const actual = { bazi: { fourColumns: { day: "庚午", tianyiSchool: "xieji" }, direction: [{ mainDirect: "丁卯", gong12God: [] }] } };
  const args = { kind: "bazi", name: "WebView IPC", params: { gender: 1 } };
  const info = { command: "calculate_chart", projection: { referencePointer: "", candidatePointer: "/result" } };
  const row = { httpStatus: 200, requestText: "{}", decodedText: JSON.stringify(expected) };
  const sample = { args, info, row, extensions: { "/bazi/fourColumns/tianyiSchool": "xieji", "/bazi/direction/0/gong12God": [] } };
  const reply = result => ({ resolved: true, value: { ...args, params: { gender: "male" }, result, coreVersion: "xuanyu-rust", calculatedAt: "2026-12-03T00:00:00Z" } });
  assert.deepEqual(compareDesktopConsumer(sample, reply(actual)), []);
  assert.equal(actual.bazi.fourColumns.tianyiSchool, "xieji");
  const changed = structuredClone(actual);
  changed.bazi.fourColumns.tianyiSchool = "ziping";
  changed.bazi.fourColumns.day = "辛未";
  changed.bazi.unregistered = true;
  delete changed.bazi.direction[0].gong12God;
  assert.deepEqual(compareDesktopConsumer(sample, reply(changed)).map(row => row.path),
    ["/bazi/fourColumns/tianyiSchool", "/bazi/direction/0/gong12God", "/bazi/fourColumns/day", "/bazi/unregistered"]);
});

test("desktop checks the native solar return position alongside the source result", async () => {
  const { compareDesktopConsumer } = await import("../abi/desktop-consumer-cases.mjs");
  const expected = { date: "2026-05-19 08:10:00", dirParams: { lat: "39n54", lon: "116e24" }, chart: { objects: [] } };
  const value = { ...expected, pos: { lat: 39.9, lon: 116.4 } };
  const sample = {
    args: {},
    info: { command: "astro_predictive_native", projection: { referencePointer: "/Result", candidatePointer: "" } },
    row: { httpStatus: 200, requestText: "{}", decodedText: JSON.stringify({ ResultCode: 0, Result: expected }) },
    extensions: { "/pos": { lat: 39.9, lon: 116.4 } },
  };
  const compare = value => compareDesktopConsumer(sample, { resolved: true, value });
  assert.deepEqual(compare(value), []);
  assert.deepEqual(compare(expected).map(row => row.path), ["/pos"]);
  assert.deepEqual(compare({ ...value, pos: { lat: 39.9, lon: 0 }, date: "2026-05-19 08:11:00", extra: true })
    .map(row => row.path), ["/pos/lon", "/date", "/extra"]);
  assert.deepEqual(value.pos, { lat: 39.9, lon: 116.4 });
});

test("archive calculation sends the parameters returned by storage and checks the independent result", async () => {
  const { recalculateDesktopArchive } = await import("../abi/desktop-consumer-cases.mjs");
  const args = { kind: "shaozi", name: "Synthetic", params: { date: "1990-05-18", options: { ke: 3 } } };
  const result = { pillars: ["a", "b"] };
  const initial = { resolved: true, value: { ...args, coreVersion: "xuanyu-rust-contract", calculatedAt: "2026-12-03T00:00:00Z", result } };
  const sample = { args, info: { id: "test", targetId: "runtime:shaozi/tauri", command: "calculate_contract_chart",
    projection: { referencePointer: "/Result", candidatePointer: "/result" } }, row: { httpStatus: 200,
    requestText: JSON.stringify(args.params), decodedText: JSON.stringify({ ResultCode: 0, Result: result }) } };
  const archiveId = "a".repeat(8) + "-0001-0002-0003-" + "b".repeat(12);
  for (const scenario of ["valid", "legacy-gender", "changed-on-read", "wrong-recalculation"]) {
    const legacy = scenario === "legacy-gender";
    const request = legacy ? { ...sample, args: { ...args, params: { ...args.params, gender: 1 } } } : sample;
    const restoredArgs = legacy ? { ...args, params: { ...args.params, gender: "male" } } : args;
    const initialChart = { ...initial, value: { ...initial.value, ...restoredArgs } };
    const passes = scenario === "valid" || legacy;
    let saved;
    const calls = [];
    const observed = await recalculateDesktopArchive(request, initialChart, async (command, body) => {
      calls.push(command);
      if (command === "local_storage_request") {
        if (body.method === "POST") saved = { id: archiveId, chart: structuredClone(body.body.chart) };
        const data = structuredClone(saved);
        if (body.method === "GET" && scenario === "changed-on-read") data.chart.params.options.ke = 4;
        return { resolved: true, value: { status: 200, data } };
      }
      assert.deepEqual(body, restoredArgs);
      return passes ? initialChart : { resolved: true, value: { ...initialChart.value, result: { pillars: [] } } };
    });
    assert.equal(observed.status, passes ? "passed" : "failed");
    assert.deepEqual(calls, ["local_storage_request", "local_storage_request",
      ...(scenario === "changed-on-read" ? [] : ["calculate_contract_chart"])]);
  }
});
