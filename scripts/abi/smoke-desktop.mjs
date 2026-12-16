import assert from "node:assert/strict";
import { execFileSync, spawn } from "node:child_process";
import { createHash, randomUUID } from "node:crypto";
import { createReadStream } from "node:fs";
import { lstat, mkdir, mkdtemp, readFile, realpath, rm, writeFile } from "node:fs/promises";
import { createServer } from "node:net";
import { basename, dirname, isAbsolute, join, relative, resolve, sep, win32 } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { gunzipSync } from "node:zlib";
import { verifyPublicRelease } from "../../deploy/public-web/verify-release.mjs";
import { electionReferenceRecordings, loadElectionReferenceCases } from "./election-reference-cases.mjs";
import { legacyV316Revision, loadDesktopLegacyV316 } from "./desktop-legacy-v316.mjs";
import { desktopConsumerCases, desktopConsumerCoverage, desktopConsumerObservation, desktopTargetProjectionArgs,
  isArchivableSample, loadDesktopConsumerPlan, loadDesktopOrderedSequence, recalculateDesktopArchive } from "./desktop-consumer-cases.mjs";

const root = fileURLToPath(new URL("../../", import.meta.url));
const supervisorScript = join(root, "scripts/run-owned.py");
const reactVersion = 'document.querySelector(\'meta[name="xuanyu-web-release"]\')?.content ?? null';
const natalFile = "web/tests/fixtures/germany-mount-http-reference.json.gz";
const baziFile = "rust/astrostudycn/test-data/backend-bazi-birth-original.json.gz";
const natalSha256 = "f1b423c9806a450ab2b6201a7ea7cb0b27754327100e8bd042b63235e0649d6b";
const baziSha256 = "aefa9c10ce6b3c3b451d7507b0d09904184c0608e2e91762ad9f4a574c770bf4";
export const desktopReplayCount = 44 + electionReferenceRecordings.reduce((count, recording) => count + recording.count, 0);
const localReplayCount = desktopReplayCount + 4;
export const desktopReplayReport = "target/workspace-test-artifacts/release-assurance-desktop-ipc.json";
export const desktopLocalReplayReport = "target/workspace-test-artifacts/desktop-local-parity-ipc.json";
export const desktopReplaySchema = "xuanyu-desktop-webview-ipc-v2";
const hash = value => createHash("sha256").update(value).digest("hex");
const json = value => JSON.parse(JSON.stringify(value));

export function selectDesktopPage(targets, port, pid) {
  const pages = targets.filter(target => target.type === "page");
  assert.equal(pages.length, 1, "Expected one owned WebView page");
  const { id, url, webSocketDebuggerUrl } = pages[0];
  assert.match(id, /^[\w-]+$/, "Invalid WebView target ID");
  const page = new URL(url);
  assert.ok(["http://tauri.localhost", "https://tauri.localhost"].includes(page.origin) &&
    ["/", "/index.html"].includes(page.pathname) &&
    /^[a-f0-9]+-\d+$/.test(page.searchParams.get("native_shell") ?? "") &&
    page.searchParams.get("native_shell").endsWith("-" + pid) &&
    !page.username && !page.password, "Target page is outside the owned Tauri WebView");
  const socket = "ws://127.0.0.1:" + port + "/devtools/page/" + id;
  assert.equal(webSocketDebuggerUrl, socket, "WebView socket differs from the verified loopback endpoint");
  return socket;
}

export function verifyDesktopIdentity({ host, browser, listeners }, expected) {
  assert.ok(Number.isSafeInteger(host.pid) && host.pid > 0 && host.parentPid === expected.supervisorPid &&
    win32.normalize(host.path).toLowerCase() === win32.normalize(expected.executable).toLowerCase() &&
    host.sha256 === expected.sha256 && /^\d+$/.test(host.startTicks), "Unexpected WebView application process");
  assert.ok(Number.isSafeInteger(browser.pid) && browser.pid > 0 && browser.parentPid === host.pid &&
    win32.basename(browser.path).toLowerCase() === "msedgewebview2.exe" && /^\d+$/.test(browser.startTicks) &&
    browser.microsoftSigned === true, "WebView2 process has unexpected ownership or publisher");
  assert.ok(listeners.some(item => item.address === "127.0.0.1") && listeners.every(item =>
    ["127.0.0.1", "::1"].includes(item.address) && item.port === expected.port && item.pid === browser.pid),
  "WebView listeners are not exclusively owned loopback listeners");
}

function inspectWindows(query) {
  const args = ["-NoProfile", "-NonInteractive", "-Command", query];
  const options = { cwd: root, encoding: "utf8", timeout: 30000, windowsHide: true };
  try { return JSON.parse(execFileSync("pwsh.exe", args, options)); }
  catch (error) {
    if (error.code !== "ENOENT" && error.code !== "ETIMEDOUT") throw error;
    return JSON.parse(execFileSync("powershell.exe", args, options));
  }
}

function inspectRuntime(supervisorPid, port) {
  assert.ok(Number.isSafeInteger(supervisorPid) && supervisorPid > 0);
  // Follow the reference recorder's read-only PowerShell process inspection.
  // Process command lines and environment values may contain secrets.
  const query = String.raw`
    $ErrorActionPreference = 'Stop'
    [Console]::OutputEncoding = [Text.UTF8Encoding]::new($false)
    $hosts = @(Get-CimInstance Win32_Process -Filter 'ParentProcessId = ${supervisorPid}' | Where-Object Name -eq 'xuanyu.exe')
    $listeners = @(Get-NetTCPConnection -State Listen -LocalPort ${port} -ErrorAction SilentlyContinue)
    if ($hosts.Count -ne 1 -or !$listeners.Count) { 'null'; exit 0 }
    $hostProcess = Get-Process -Id $hosts[0].ProcessId
    $browserId = $listeners[0].OwningProcess
    $browserProcess = Get-Process -Id $browserId
    $browser = Get-CimInstance Win32_Process -Filter ('ProcessId = ' + $browserId)
    $signature = Get-AuthenticodeSignature -LiteralPath $browserProcess.Path
    $microsoftSigned = $signature.Status -eq 'Valid' -and $signature.SignerCertificate.Subject -match '(^|,\s*)O=Microsoft Corporation(,|$)'
    $executableFile = [IO.File]::OpenRead($hostProcess.Path)
    $digest = [Security.Cryptography.SHA256]::Create()
    try { $fileHash = [BitConverter]::ToString($digest.ComputeHash($executableFile)).Replace('-', '').ToLowerInvariant() }
    finally { $digest.Dispose(); $executableFile.Dispose() }
    $observation = @{
      host = @{
        pid = $hostProcess.Id; parentPid = $hosts[0].ParentProcessId; path = $hostProcess.Path
        sha256 = $fileHash
        startTicks = $hostProcess.StartTime.ToUniversalTime().Ticks.ToString()
      }
      browser = @{
        pid = $browserId; parentPid = $browser.ParentProcessId; path = $browserProcess.Path
        startTicks = $browserProcess.StartTime.ToUniversalTime().Ticks.ToString()
        version = $browserProcess.FileVersion
        microsoftSigned = $microsoftSigned
      }
      listeners = @($listeners | Sort-Object LocalAddress | ForEach-Object {
        @{ address = [string]$_.LocalAddress; port = [int]$_.LocalPort; pid = [int]$_.OwningProcess }
      })
    }
    ConvertTo-Json -InputObject $observation -Depth 6 -Compress`;
  return inspectWindows(query);
}

function verifyRuntimeStopped({ host, browser }) {
  const processes = inspectWindows(`
    $running = @(Get-Process -Id ${host.pid}, ${browser.pid} -ErrorAction SilentlyContinue | ForEach-Object {
      @{ pid = $_.Id; startTicks = $_.StartTime.ToUniversalTime().Ticks.ToString() }
    })
    ConvertTo-Json -InputObject $running -Compress`);
  for (const expected of [host, browser]) {
    assert.ok(!processes.some(item => item.pid === expected.pid && item.startTicks === expected.startTicks),
      "An owned WebView process is still running");
  }
}

async function checkPortFree(port) {
  for (const host of ["127.0.0.1", "::1"]) {
    const probe = createServer();
    await new Promise((resolve, reject) => {
      probe.once("error", error => {
        if (host === "::1" && ["EAFNOSUPPORT", "EADDRNOTAVAIL"].includes(error.code)) resolve();
        else reject(error);
      });
      probe.listen({ host, port, exclusive: true, ipv6Only: host === "::1" }, () => probe.close(resolve));
    });
  }
}

export async function waitForDesktopPortRelease(probe, { timeoutMs = 90_000, now = Date.now, pause = delay } = {}) {
  const deadline = now() + timeoutMs;
  for (;;) {
    try { await probe(); return; }
    catch (error) {
      const remaining = deadline - now();
      if (!['EADDRINUSE', 'EACCES'].includes(error.code) || remaining <= 0) throw error;
      await pause(Math.min(250, remaining));
    }
  }
}

async function getJson(port, path) {
  const response = await fetch("http://127.0.0.1:" + port + path, { redirect: "error", signal: AbortSignal.timeout(3000) });
  assert.equal(response.status, 200, "WebView metadata HTTP status");
  return response.json();
}

async function waitForDesktopPage(port, pid, report) {
  const deadline = Date.now() + 12000;
  while (Date.now() < deadline) {
    const targets = await getJson(port, "/json/list");
    try { return selectDesktopPage(targets, port, pid); }
    catch (error) {
      report.targetIssue = error.message;
      report.observedPages = targets.filter(target => target.type === "page").map(target => {
        const url = new URL(target.url);
        return { protocol: url.protocol, origin: url.origin, pathname: url.pathname,
          nativeShell: /^[a-f0-9]+-\d+$/.test(url.searchParams.get("native_shell") ?? "") };
      });
      await delay(300);
    }
  }
  throw new Error(report.targetIssue ?? "Timed out waiting for the verified WebView page");
}

async function connect(socketUrl, deadline) {
  const socket = new WebSocket(socketUrl);
  try {
    await new Promise((resolve, reject) => {
      const signal = AbortSignal.timeout(6000);
      socket.addEventListener("open", resolve, { once: true, signal });
      socket.addEventListener("error", () => reject(new Error("WebView connection failed")), { once: true, signal });
      signal.addEventListener("abort", () => reject(new Error("WebView connection timed out")), { once: true });
    });
  } catch (error) {
    socket.close();
    throw error;
  }
  let sequence = 0;
  return { socket, evaluate(expression) {
    assert.equal(socket.readyState, WebSocket.OPEN, "WebView connection closed");
    const remaining = deadline - Date.now();
    assert.ok(remaining > 0, "Windows WebView replay deadline elapsed");
    const id = ++sequence;
    return new Promise((resolve, reject) => {
      const signal = AbortSignal.timeout(Math.min(45000, remaining));
      const handle = event => {
        const message = JSON.parse(event.data);
        if (message.id !== id) return;
        socket.removeEventListener("message", handle);
        if (message.error || message.result.exceptionDetails) reject(new Error("WebView evaluation failed"));
        else resolve(message.result.result.value);
      };
      socket.addEventListener("message", handle, { signal });
      signal.addEventListener("abort", () => reject(new Error("WebView command timed out")), { once: true });
      socket.send(JSON.stringify({ id, method: "Runtime.evaluate", params: { expression, awaitPromise: true, returnByValue: true } }));
    });
  } };
}

async function readReference(file, expectedSha) {
  const bytes = await readFile(join(root, file));
  assert.equal(hash(bytes), expectedSha, file);
  return JSON.parse(gunzipSync(bytes));
}

function referenceChart(result) {
  const normalized = json(result);
  // The PC contract adds predictives and each source has its own revision stamp.
  delete normalized.params.pdSyncRev;
  delete normalized.predictives;
  return normalized;
}

async function exerciseDesktopConsumers(invoke, invokeBatch, report, plan) {
  const archiveKinds = new Set();
  let nextProgress = Date.now() + 30000;
  Object.assign(report, { referenceRoot: plan.referenceRoot, referenceRevision: plan.referenceRevision,
    referenceCheckout: plan.referenceCheckout, referenceSourceFiles: plan.panels.sourceFiles, referenceLocalYear: plan.panels.localYear,
    ...(plan.targetProjectionSha256 && { targetProjectionSha256: plan.targetProjectionSha256,
      unrecapturedOriginalCompositions: plan.unrecapturedOriginalCompositions,
      outsideOriginalPanelInputs: plan.outsideOriginalPanelInputs }),
    coverageSha256: plan.coverageSha256, consumerCases: [], archiveCases: [] });
  const batch = [];
  async function flush() {
    if (!batch.length) return;
    const replies = await invokeBatch(batch.map(({ info, args }) => [info.command, args]));
    assert.equal(replies.length, batch.length);
    for (const [index, sample] of batch.entries()) {
      const reply = replies[index];
      report.consumerCases.push(desktopConsumerObservation(sample, reply));
      if (isArchivableSample(sample) && !archiveKinds.has(sample.info.targetId)) {
        archiveKinds.add(sample.info.targetId);
        report.archiveCases.push(await recalculateDesktopArchive(sample, reply, invoke));
      }
    }
    batch.length = 0;
    if (Date.now() >= nextProgress) {
      console.error("Desktop comparisons:", report.consumerCases.length, "last", report.consumerCases.at(-1).id);
      nextProgress = Date.now() + 30000;
    }
  }
  for (const sample of desktopConsumerCases(plan, report.selectedTargets)) {
    batch.push(sample);
    // CDP carries small JS method results in groups. Native calls are always
    // awaited individually in source order, including within each group.
    // A BaZi result includes the full luck tables. Limit that group so it can
    // finish within one CDP evaluation during a concurrent workspace build.
    const limit = sample.info.targetId === "runtime:bazi/tauri" ? 8 : 32;
    if (batch.length >= limit || sample.info.recording.type !== "live-original-module") await flush();
  }
  await flush();
  report.coverage = desktopConsumerCoverage(plan, report.consumerCases);
  if (report.selectedTargets) {
    assert.deepStrictEqual(report.coverage.tested, report.selectedTargets, "Missing selected desktop observations");
  }
}

async function replay({ evaluate }, report, database, consumerPlan, sequence, dianjiFixture) {
  if (report.expectedLocalEntrypoint) {
    const script = await evaluate(`(async () => {
      const source = document.querySelector('script[type="module"][src]')?.src;
      if (!source || new URL(source).origin !== location.origin) return null;
      const response = await fetch(source, { cache: "no-store" });
      if (!response.ok) return null;
      const bytes = await response.arrayBuffer();
      const digest = await crypto.subtle.digest("SHA-256", bytes);
      return { path: new URL(source).pathname, sha256: [...new Uint8Array(digest)]
        .map(byte => byte.toString(16).padStart(2, "0")).join("") };
    })()`);
    assert.deepStrictEqual(script, report.expectedLocalEntrypoint, "The embedded Web entrypoint differs from the local build");
    report.localEntrypoint = script;
  } else {
    report.webRelease = await evaluate(reactVersion);
    assert.equal(report.webRelease, report.expectedWebRelease, "The embedded Web version differs from the verified Web build");
  }
  async function invokeBatch(requests) {
    return evaluate("(async requests => { const replies = []; for (const [command, args] of requests) {" +
      "try { replies.push({ resolved: true, value: await window.__TAURI_INTERNALS__.invoke(command, args) }); } " +
      "catch (error) { replies.push({ resolved: false, value: String(error) }); } } return replies; })(" + JSON.stringify(requests) + ")");
  }
  const invoke = async (command, args) => (await invokeBatch([[command, args]]))[0];
  if (sequence) {
    report.orderedSequence = { name: sequence.name, identity: sequence.identity, inputs: sequence.inputs,
      referenceCheckout: consumerPlan.referenceCheckout, cases: [] };
    for (const sample of sequence.samples) {
      report.orderedSequence.cases.push(desktopConsumerObservation(sample, await invoke(sample.info.command, sample.args)));
    }
    return;
  }
  if (dianjiFixture) await exerciseDesktopDianji(invoke, report, dianjiFixture);
  if (report.scope === "dianji-figure-lifecycle") return;
  if (report.scope !== "selected-consumer-results") await replayLegacy(invoke, report, database, consumerPlan?.referenceRevision);
  if (consumerPlan) await exerciseDesktopConsumers(invoke, invokeBatch, report, consumerPlan);
}

async function replayLegacy(invoke, report, database, referenceRevision) {
  const [natal, bazi, scans] = await Promise.all([
    readReference(natalFile, natalSha256), readReference(baziFile, baziSha256), loadElectionReferenceCases(),
  ]);
  const current = referenceRevision === legacyV316Revision ? loadDesktopLegacyV316(root) : null;
  async function run(id, command, args, check) {
    const row = { id, command, args };
    report.cases.push(row);
    const reply = await invoke(command, args);
    row.reply = reply;
    row.replySha256 = hash(JSON.stringify(reply));
    try {
      await check(reply);
      row.status = "passed";
    } catch (error) {
      row.status = "failed";
      row.issue = error.message.slice(0, 1200);
    }
    return reply.resolved ? reply.value : undefined;
  }
  function resolved({ resolved, value }) {
    assert.equal(resolved, true, typeof value === "string" ? value : "Unexpected WebView rejection");
    return value;
  }
  function compareRpc({ resolved, value }, status, data) {
    const observed = resolved ? { httpStatus: 200, body: value } : JSON.parse(value);
    assert.deepStrictEqual(json(observed), json({ httpStatus: status, body: data }));
  }
  await run("native-capabilities", "get_backend_info", {}, reply => {
    const info = resolved(reply);
    assert.equal(info.engine, "tauri-rust-native");
    assert.ok(info.capabilities.includes("calculate_chart") && info.capabilities.includes("pc_operation"));
  });
  const natalSource = current?.reference("astrology/natal", "java-direct", "/chart", natal.natal.params);
  if (natalSource) assert.equal(natalSource.httpStatus, 200);
  const chart = await run("astrology/natal", "pc_operation", { request: { version: 1, operation: "astro.chart", params: natal.natal.params } }, reply => {
    const value = resolved(reply);
    assert.deepStrictEqual(Object.keys(value).sort(), ["coreVersion", "input", "operation", "receivedAt", "response", "version"]);
    assert.equal(value.version, 1);
    assert.equal(value.operation, "astro.chart");
    assert.equal(value.coreVersion, "xuanyu-rust-pc-0.3");
    assert.ok(!Number.isNaN(Date.parse(value.receivedAt)));
    assert.deepStrictEqual(json(value.input), json(natal.natal.params));
    assert.deepStrictEqual(json(value.response), json({ ResultCode: 0, Result: value.response.Result }));
    if (natalSource) assert.deepStrictEqual(json(value.response), json(JSON.parse(natalSource.decodedText)));
    else assert.deepStrictEqual(referenceChart(value.response.Result), referenceChart(natal.natal.result));
  });
  report.references = current?.references ?? [{ file: natalFile, sha256: natalSha256, commit: natal.commit },
    { file: baziFile, sha256: baziSha256 }, ...electionReferenceRecordings];
  for (const row of bazi.cases) {
    const id = "bazi/" + row.id;
    const original = current?.reference(id, "java-direct", "/bazi/birth", row.request);
    const data = original ? JSON.parse(original.decodedText) :
      row.error ? { ResultCode: row.error.code, Result: row.error.message } : { ResultCode: 0, Result: row.expected };
    await run(id, "universal_backend_rpc", { endpoint: "reference/java/bazi/birth", payload: row.request },
      reply => compareRpc(reply, original?.httpStatus ?? (row.error ? 500 : 200), data));
  }
  for (const row of scans) {
    assert.equal(hash(row.requestText), row.requestSha256, row.id);
    assert.equal(hash(row.decodedText), row.decodedSha256, row.id);
    const payload = JSON.parse(row.requestText);
    const original = current?.reference(row.id, "python-direct", row.endpoint, payload) ?? row;
    await run(row.id, "universal_backend_rpc", { endpoint: "reference/python" + row.endpoint, payload },
      reply => compareRpc(reply, original.httpStatus, JSON.parse(original.decodedText)));
  }
  current?.verifyComplete();
  if (report.expectedLocalEntrypoint) {
    const signedEvent = { kind: "newmoon", direction: "next", fromDate: "-0044/03/15" };
    const bce = { kind: "newmoon", jd: 1705430.698218, date: "-0044/03/20", time: "04:45:26", zone: "+00:00" };
    await run("acg/source-signed-bce-event", "universal_backend_rpc",
      { endpoint: "reference/python/location/acgevent", payload: signedEvent },
      reply => compareRpc(reply, 200, { ResultCode: 0, Result: bce }));
    const workbenchEvent = { ...signedEvent, fromDate: "0044/03/15", ad: 0, zone: "+08:00" };
    const javaEvent = { kind: "newmoon", jd: 1737205.634104, date: "0044/03/18", time: "03:13:07", zone: "+00:00" };
    await run("acg/workbench-legacy-era-event", "universal_backend_rpc",
      { endpoint: "location/acgevent", payload: workbenchEvent },
      reply => compareRpc(reply, 200, { ResultCode: 0, Result: javaEvent, completeAcgAvailable: false }));
    const dice = { date: "1990/01/01", time: "12:00:00", zone: "+08:00", lat: "39n54", lon: "116e24", planet: "Sun", sign: "Aries", house: 0 };
    await run("dice/raw-python-missing-hsys", "universal_backend_rpc", { endpoint: "reference/python/predict/dice", payload: dice },
      reply => compareRpc(reply, 200, { ResultCode: 0, Result: { err: "param error" } }));
    const point = { date: dice.date, time: dice.time, zone: dice.zone, lat: dice.lat, lon: dice.lon, hsys: 0, clickLat: 39.9, clickLon: 116.4 };
    await run("acg/point-whole-sign-numeric-zero", "universal_backend_rpc",
      { endpoint: "reference/java/location/acgpoint", payload: point }, reply => {
        const result = resolved(reply).Result;
        assert.equal(result.hsys, "W");
        assert.equal(result.cusps[0], 0);
      });
  }
  const initial = await run("archives/initial", "local_storage_request", { method: "GET", path: "/archives" }, async reply => {
    const value = resolved(reply);
    assert.equal(value.status, 200);
    assert.ok(Array.isArray(value.data.items) && !value.data.items.length, "Expected an empty local archive list");
    if (database) assert.ok((await lstat(database)).isFile() && await realpath(database) === database, "Local database is outside the probe directory");
  });
  if (initial?.status === 200 && chart?.response?.ResultCode === 0 && chart.response.Result &&
      typeof chart.response.Result === "object") {
    const archive = { kind: "astrology", name: "合成 WebView IPC", coreVersion: chart.coreVersion,
      calculatedAt: chart.receivedAt, params: chart.input, result: chart.response.Result, calculationFormat: "pc-v1" };
    const saved = await run("archives/create", "local_storage_request", { method: "POST", path: "/archives", body: { chart: archive } }, reply => {
      const value = resolved(reply);
      assert.equal(value.status, 200);
      assert.match(value.data.id, /^[0-9a-f-]{36}$/);
      assert.equal(value.data.name, archive.name);
      assert.deepStrictEqual(json(value.data.chart), json(archive));
    });
    if (saved?.data?.id) {
      await run("archives/read", "local_storage_request", { method: "GET", path: "/archives/" + saved.data.id }, reply => {
        const value = resolved(reply);
        assert.equal(value.status, 200);
        assert.deepStrictEqual(json(value.data), json(saved.data));
      });
      await run("archives/list-summary", "local_storage_request", { method: "GET", path: "/archives" }, reply => {
        const value = resolved(reply);
        assert.equal(value.status, 200);
        assert.equal(value.data.total, 1);
        assert.equal(value.data.items.length, 1);
        assert.equal(value.data.items[0].id, saved.data.id);
        assert.ok(!Object.hasOwn(value.data.items[0].chart, "result"));
      });
    }
  }
}

export async function validateDesktopLegacyCalls(rows, local, referenceRevision) {
  const expected = { expectedLocalEntrypoint: local, cases: [] };
  let index = 0;
  await replayLegacy((command, args) => {
    const actual = rows[index++];
    assert.equal(actual?.command, command, "Registered native command");
    assert.deepStrictEqual(actual.args, args);
    assert.ok(typeof actual.reply?.resolved === "boolean", "Missing raw IPC reply");
    return actual.reply;
  }, expected, undefined, referenceRevision);
  assert.equal(index, rows.length);
  for (const [i, row] of expected.cases.entries()) {
    assert.equal(rows[i].id, row.id);
    assert.equal(rows[i].replySha256, row.replySha256);
    assert.equal(rows[i].status, row.status);
  }
}

async function digestFile(path) {
  const digest = createHash("sha256");
  for await (const bytes of createReadStream(path)) digest.update(bytes);
  return digest.digest("hex");
}

export async function loadDesktopDianjiFixture(root, name, sha256) {
  assert.match(sha256 ?? "", /^[0-9a-f]{64}$/);
  const path = await realpath(resolve(root, name));
  const directory = await realpath(join(root, "target/workspace-test-artifacts"));
  assert.equal(directory, join(root, "target/workspace-test-artifacts"));
  const location = relative(directory, path);
  assert.ok(location && !isAbsolute(location) && !location.split(sep).includes("..") && basename(path) === "fixture.json");
  const bytes = await readFile(path);
  assert.equal(hash(bytes), sha256, "Dianji source fixture SHA-256 differs");
  const fixture = JSON.parse(bytes);
  const { book, img, mime, referenceRegistry } = fixture;
  assert.match(book, /^[a-z0-9][a-z0-9-]{0,80}$/);
  assert.match(img, /^[a-f0-9]{8,64}\.png$/);
  assert.equal(mime, "image/png");
  assert.equal(fixture.archiveMember, `figures/${book}/${img}`);
  assert.ok(Number.isSafeInteger(referenceRegistry.idx) && referenceRegistry.idx >= 0 &&
    Number.isSafeInteger(referenceRegistry.blockIndex) && referenceRegistry.blockIndex >= 0);
  const sourceImage = join(dirname(path), img);
  assert.equal(await realpath(sourceImage), sourceImage);
  const data = await readFile(sourceImage);
  assert.deepStrictEqual(data.subarray(0, 8), Buffer.from("89504e470d0a1a0a", "hex"));
  assert.equal(data.length, fixture.imageBytes);
  assert.equal(hash(data), fixture.sha256);
  assert.ok(fixture.sha256.startsWith(img.split(".")[0]));
  return { path, sha256, source: fixture.source, book, img, mime, referenceRegistry, imageSha256: fixture.sha256, data };
}

export function desktopDianjiOperations(fixture) {
  const { book, img, mime, data, referenceRegistry } = fixture;
  const payload = { book, img };
  const encoded = data.toString("base64");
  const empty = { installed: 0, total: 1222, bytes: 0, complete: false };
  const present = { ...empty, installed: 1, bytes: data.length };
  return [
    ["chapter", { id: book, idx: referenceRegistry.idx, layer: "reading" }, value => {
      const block = value?.blocks?.[referenceRegistry.blockIndex];
      return { img: block?.img, kind: block?.k, title: block?.t };
    }, { img, kind: "f", title: referenceRegistry.title }],
    ["figures_status", {}, value => value, empty],
    ["figure", payload, null, "dianji.figure.not_installed"],
    ["figure_put", { ...payload, data: encoded }, value => value, { written: true }],
    ["figure_put", { ...payload, data: encoded }, value => value, { written: false }],
    ["figures_status", {}, value => value, present],
    ["figure", payload, value => value, { mime, data: encoded }],
    ["figures_remove", {}, value => value, { removed: 1 }],
    ["figures_status", {}, value => value, empty],
    ["figure", payload, null, "dianji.figure.not_installed"],
  ];
}

async function exerciseDesktopDianji(invoke, report, fixture) {
  const { data: _image, ...identity } = fixture;
  report.dianji = { fixture: identity, cases: [] };
  for (const [action, payload, project, expected] of desktopDianjiOperations(fixture)) {
    const args = { action, payload };
    const rawReply = await invoke("dianji_rpc", args);
    const reply = project && rawReply.resolved ? { ...rawReply, value: project(rawReply.value) } : rawReply;
    const row = { id: "dianji/" + action + "/" + report.dianji.cases.length, command: "dianji_rpc",
      args, reply, replySha256: hash(JSON.stringify(reply)), status: "passed" };
    try {
      assert.deepStrictEqual(reply, { resolved: !!project, value: expected });
    } catch (error) {
      row.status = "failed";
      row.issue = error.message;
    }
    report.dianji.cases.push(row);
  }
}

export function parseDesktopSmokeArgs(args) {
  const { values } = parseArgs({ args, options: { sha256: { type: "string" },
    "local-build": { type: "boolean" }, port: { type: "string", default: "18196" }, report: { type: "string" },
    kind: { type: "string", multiple: true }, sequence: { type: "string" },
    "predictive-java": { type: "boolean" }, "sign-predictive-natal": { type: "boolean" }, "pc-relative": { type: "boolean" },
    "planetarium-java": { type: "boolean" },
    "target-projection": { type: "string" }, "target-projection-sha256": { type: "string" },
    "plan-only": { type: "boolean" },
    "dianji-fixture": { type: "string" }, "dianji-fixture-sha256": { type: "string" },
    "dianji-only": { type: "boolean" },
    "consumer-only": { type: "boolean" },
    "embedded-entrypoint": { type: "string" }, "embedded-entrypoint-sha256": { type: "string" } } });
  const targetArgs = desktopTargetProjectionArgs({ targetProjection: values["target-projection"],
    targetProjectionSha256: values["target-projection-sha256"] });
  if (targetArgs.length) {
    assert.ok(values["local-build"] && (values.report || values["plan-only"]), "A target projection requires a local build and a new report");
    assert.ok(!values.sequence, "A target projection cannot be combined with a historical ordered sequence");
  }
  if (values["dianji-fixture"] !== undefined || values["dianji-fixture-sha256"] !== undefined) {
    assert.ok(values["dianji-fixture"] && /^[0-9a-f]{64}$/.test(values["dianji-fixture-sha256"] ?? "") &&
      values["local-build"] && values.report && !values.sequence && !values["plan-only"],
    "Supply both Dianji fixture pins for a local build and a new report");
  }
  if (values["dianji-only"]) {
    assert.ok(values["dianji-fixture"] && !targetArgs.length && !values.kind && !values["predictive-java"] &&
      !values["sign-predictive-natal"] && !values["pc-relative"] && !values["planetarium-java"] && !values["consumer-only"],
    "Dianji-only is an independent fixture-scoped run");
  }
  if (values["consumer-only"]) {
    assert.ok(targetArgs.length && values["local-build"] && values.report && values.kind?.length &&
      !values["dianji-fixture"] && !values["plan-only"], "Consumer-only requires a pinned local target, selected kinds, and a new report");
  }
  return values;
}

async function main(args) {
  assert.equal(process.platform, "win32", "Desktop WebView smoke requires Windows");
  const values = parseDesktopSmokeArgs(args);
  const local = values["local-build"] === true;
  const expectedHash = values.sha256;
  const port = Number(values.port), offlineProxyPort = port + 1;
  assert.ok(/^[1-9]\d*$/.test(values.port) && port >= 1024 && port < 65535, "Invalid desktop loopback port");
  assert.ok(values["plan-only"] || /^[0-9a-f]{64}$/.test(expectedHash),
    "Supply --sha256 with the Windows candidate executable hash");
  const executionDeadline = Date.now() + (local ? 2700000 : 220000);
  const workspace = await realpath(root);
  const dianjiFixture = values["dianji-fixture"] ? await loadDesktopDianjiFixture(workspace,
    values["dianji-fixture"], values["dianji-fixture-sha256"]) : null;
  if (values["predictive-java"]) {
    assert.ok(local && (values.report || values["plan-only"]) && !values.sequence,
      "Predictive Java comparisons require a local build and their own new report");
  }
  const predictiveSource = values["predictive-java"] ? "java-direct" : "python-direct";
  const signedPredictiveNatal = values["sign-predictive-natal"] === true;
  if (signedPredictiveNatal) {
    assert.ok(values["predictive-java"] && values.kind?.length && values.kind.every(kind => ["solarreturn", "lunarreturn"].includes(kind)),
      "Signed natal comparison requires selected Java solar or lunar returns");
  }
  const pcRelative = values["pc-relative"] === true;
  const planetariumJava = values["planetarium-java"] === true;
  if (planetariumJava) {
    assert.ok(local && values.report && !values.sequence && !signedPredictiveNatal && values.kind?.includes("planetarium"),
      "Planetarium Java comparisons require a selected local planetarium kind and their own new report");
  }
  if (pcRelative) {
    assert.ok(local && values.report && values.kind?.some(kind => ["composite", "synastry"].includes(kind)) && !values.sequence,
      "PC relative comparisons require a selected local relative kind and their own new report");
  }
  const consumerPlan = local && !values["dianji-only"] ? await loadDesktopConsumerPlan(workspace, { predictiveSource, signedPredictiveNatal, pcRelative, planetariumJava,
    targetProjection: values["target-projection"], targetProjectionSha256: values["target-projection-sha256"] }) : null;
  let sequence;
  if (values.sequence) {
    assert.ok(local && values.report && !values.kind, "An ordered sequence requires --local-build and its own new report");
    sequence = await loadDesktopOrderedSequence(consumerPlan, values.sequence);
  }
  let selectedTargets;
  if (values.kind) {
    assert.ok(local && (values.report || values["plan-only"]), "Selected kinds require --local-build and a new --report");
    selectedTargets = [...new Set(values.kind)].sort().map(kind => "runtime:" + kind + "/tauri");
    assert.ok(selectedTargets.every(target => consumerPlan.registered.includes(target)), "Unknown selected desktop kind");
  }
  if (values["plan-only"]) {
    assert.ok(consumerPlan && !sequence, "Planning requires a local build without an ordered run");
    const planned = new Map();
    for (const { info } of desktopConsumerCases(consumerPlan, selectedTargets)) {
      const group = planned.get(info.targetId) ?? { count: 0, scopes: new Set(), commands: new Set() };
      group.count++;
      group.scopes.add(info.scope ?? "full-complete");
      group.commands.add(info.command);
      planned.set(info.targetId, group);
    }
    assert.ok(planned.size && (selectedTargets ?? []).every(kind => planned.has(kind)), "Missing selected desktop target cases");
    console.log(JSON.stringify({
      referenceRoot: consumerPlan.referenceRoot, referenceRevision: consumerPlan.referenceRevision,
      referenceCheckout: consumerPlan.referenceCheckout, coverageSha256: consumerPlan.coverageSha256,
      targetProjectionSha256: consumerPlan.targetProjectionSha256,
      recordingRevision: consumerPlan.targetProjectionSha256 ? consumerPlan.referenceRevision : undefined,
      unrecapturedOriginalCompositions: consumerPlan.unrecapturedOriginalCompositions,
      outsideOriginalPanelInputs: consumerPlan.outsideOriginalPanelInputs,
      cases: Object.fromEntries([...planned].map(([target, entry]) => [target, { count: entry.count,
        scopes: [...entry.scopes], commands: [...entry.commands] }])),
    }));
    return 0;
  }
  const target = await realpath(join(workspace, "target"));
  assert.equal(target, join(workspace, "target"), "Unexpected native build directory");
  const executable = await realpath(join(target, "debug/xuanyu.exe"));
  const expectedPath = join(target, "debug/xuanyu.exe");
  assert.equal(win32.normalize(executable).toLowerCase(), win32.normalize(expectedPath).toLowerCase());
  const sha256 = await digestFile(executable);
  assert.equal(sha256, expectedHash, "The Windows diagnostic executable has changed");
  const webRoot = join(workspace, "web/dist");
  let web, localEntrypoint;
  const embeddedPath = values["embedded-entrypoint"], embeddedHash = values["embedded-entrypoint-sha256"];
  if (embeddedPath || embeddedHash) {
    // A local run can pin an entrypoint already fetched from the same binary
    // if another build has since replaced the working directory's Web output.
    assert.ok(local && values.report &&
      /^\/assets\/[\w-]+\.js$/.test(embeddedPath ?? "") && /^[0-9a-f]{64}$/.test(embeddedHash ?? ""),
    "Supply an observed embedded asset path and SHA-256 for a local run with its own report");
    localEntrypoint = { path: embeddedPath, sha256: embeddedHash };
  } else if (local) {
    const index = await readFile(join(webRoot, "index.html"), "utf8");
    const match = index.match(/<script\b[^>]*\btype="module"[^>]*\bsrc="\.\/(assets\/[\w-]+\.js)"/);
    assert.ok(match, "Missing hashed entrypoint in local Web build");
    localEntrypoint = { path: "/" + match[1], sha256: await digestFile(join(webRoot, match[1])) };
  } else {
    web = await verifyPublicRelease({ root: webRoot, candidate: true });
  }
  // The supervisor reclaims its previous job and checks the port before launch.
  await checkPortFree(offlineProxyPort);

  const expectedOutput = join(target, "workspace-test-artifacts");
  await mkdir(expectedOutput).catch(error => { if (error.code !== "EEXIST") throw error; });
  const outputRoot = await realpath(expectedOutput);
  assert.equal(outputRoot, expectedOutput, "Unexpected probe output directory");
  const output = values.report ? resolve(workspace, values.report) :
    join(workspace, local ? desktopLocalReplayReport : desktopReplayReport);
  const parent = await realpath(dirname(output));
  const relativeOutput = relative(outputRoot, join(parent, basename(output)));
  assert.ok(relativeOutput && !isAbsolute(relativeOutput) && !relativeOutput.split(sep).includes("..") &&
    /^[\w.-]+\.json$/.test(basename(output)) && output === join(parent, basename(output)),
  "WebView report must be inside the workspace test artifact directory");
  try {
    const existing = await lstat(output);
    assert.ok(!values.report && existing.isFile(), "Explicit WebView report path must be new");
  }
  catch (error) { if (error.code !== "ENOENT") throw error; }
  const fixture = await mkdtemp(join(outputRoot, "desktop-webview-"));
  const dataDirectory = join(fixture, "storage");
  const report = { schema: desktopReplaySchema, runId: process.env.XUANYU_BEHAVIOR_RUN_ID || randomUUID(),
    startedAt: new Date().toISOString(), executable, sha256,
    ...(values["dianji-only"] && { scope: "dianji-figure-lifecycle" }),
    ...(values["consumer-only"] && { scope: "selected-consumer-results" }),
    ...(local ? { expectedLocalEntrypoint: localEntrypoint } : { expectedWebRelease: web.version, checkedWebFiles: web.count }),
    ...(values["predictive-java"] && { predictiveSource }),
    ...(signedPredictiveNatal && { signedPredictiveNatal }),
    ...(pcRelative && { pcRelative }),
    ...(planetariumJava && { planetariumJava }),
    ...(selectedTargets && { selectedTargets }), port, cases: [] };
  let browser;
  let child;
  let closed;
  try {
    await mkdir(dataDirectory);
    const env = { ...process.env, XUANYU_DATA_DIR: dataDirectory,
      XUANYU_XUANSHI_DATA_DIR: join(root, "rust/xuanyu-core/resources/xuanshi"),
      WEBVIEW2_USER_DATA_FOLDER: join(fixture, "profile"),
      WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS: "--remote-debugging-port=" + port +
        " --remote-debugging-address=127.0.0.1 --disable-background-networking --proxy-server=http://127.0.0.1:" +
        offlineProxyPort + " --proxy-bypass-list=*.localhost;localhost;127.0.0.1",
    };
    child = spawn("python.exe", [supervisorScript, "--replace", "port-" + port, "--stop-on-stdin-close", "--", executable], {
      cwd: root, env, stdio: ["pipe", "inherit", "inherit"], windowsHide: true,
    });
    closed = new Promise(resolve => child.once("close", (code, signal) => resolve({ code, signal })));
    await new Promise((resolve, reject) => { child.once("spawn", resolve); child.once("error", reject); });
    const expected = { supervisorPid: child.pid, executable, sha256, port };
    const deadline = Date.now() + 60000;
    let observation = null;
    while (Date.now() < deadline && child.exitCode === null && !observation) {
      observation = inspectRuntime(child.pid, port);
      if (!observation) await delay(250);
    }
    assert.ok(observation, "The owned WebView2 did not start");
    verifyDesktopIdentity(observation, expected);
    report.before = observation;
    const page = await waitForDesktopPage(port, observation.host.pid, report);
    delete report.targetIssue;
    delete report.observedPages;
    report.browserVersion = await getJson(port, "/json/version");
    browser = await connect(page, executionDeadline);
    const windowVisible = await browser.evaluate('window.__TAURI_INTERNALS__.invoke("plugin:window|is_visible", { label: "main" })');
    report.initialWindowVisible = windowVisible;
    if (local && windowVisible) {
      // Local validation also accepts the ordinary installed-style window. Hide
      // only this verified supervisor's instance for the duration of the run.
      const hidden = inspectWindows(String.raw`
        $proc = Get-Process -Id ${observation.host.pid} -ErrorAction Stop
        if ($proc.StartTime.ToUniversalTime().Ticks.ToString() -ne '${observation.host.startTicks}') { throw 'Desktop owner changed' }
        Add-Type -Name DesktopProbe -Namespace Xuanyu -MemberDefinition '[DllImport("user32.dll")] public static extern bool ShowWindowAsync(IntPtr window, int action);'
        $null = [Xuanyu.DesktopProbe]::ShowWindowAsync($proc.MainWindowHandle, 0)
        ConvertTo-Json $true`);
      assert.equal(hidden, true);
    } else {
      assert.equal(windowVisible, false, "Build the hidden desktop smoke variant before replay");
    }
    await replay(browser, report, join(dataDirectory, "xuanyu.db"), consumerPlan, sequence, dianjiFixture);
    report.after = inspectRuntime(child.pid, port);
    assert.deepStrictEqual(report.after, report.before, "WebView process identity changed during replay");
  } catch (error) {
    report.error = error.message;
  } finally {
    browser?.socket.close();
    try {
      if (child?.pid && child.exitCode === null) {
        // Closing our pipe stops only this job, independently of socket release.
        child.stdin.end();
      }
      if (closed) {
        report.exit = await Promise.race([closed, delay(15000, null, { ref: false })]);
        assert.ok(report.exit, "The Windows WebView supervisor did not exit");
      }
      if (report.before) verifyRuntimeStopped(report.before);
      await waitForDesktopPortRelease(() => checkPortFree(port));
      const fixturePath = await realpath(fixture);
      const relativeFixture = relative(outputRoot, fixturePath);
      assert.ok(relativeFixture.startsWith("desktop-webview-") && !relativeFixture.includes(sep) &&
        !isAbsolute(relativeFixture) && fixturePath === fixture, "WebView fixture path changed");
      await rm(fixturePath, { recursive: true, maxRetries: 4, retryDelay: 120 });
      report.cleanupConfirmed = true;
    } catch (error) {
      report.cleanupConfirmed = false;
      report.cleanupIssue = error.message;
    }
  }
  report.finishedAt = new Date().toISOString();
  const observations = [...report.cases, ...(report.consumerCases ?? []), ...(report.archiveCases ?? []),
    ...(report.orderedSequence?.cases ?? []), ...(report.dianji?.cases ?? [])];
  report.passed = observations.filter(row => row.status === "passed").length;
  report.failed = observations.length - report.passed;
  report.required = sequence?.samples.length ??
    ((report.scope ? 0 : local ? localReplayCount : desktopReplayCount) + (report.consumerCases?.length ?? 0) + (report.archiveCases?.length ?? 0) +
      (dianjiFixture ? desktopDianjiOperations(dianjiFixture).length : 0));
  report.ok = !report.error && report.passed === report.required && !report.failed && report.cleanupConfirmed && report.exit?.code === 0;
  const bytes = JSON.stringify(report, null, 2) + "\n";
  await writeFile(output, bytes, values.report ? { flag: "wx" } : undefined);
  console.log(JSON.stringify({ ok: report.ok, passed: report.passed, failed: report.failed,
    cleanup: report.cleanupConfirmed, error: report.error, report: output, reportSha256: hash(bytes) }));
  return report.ok ? 0 : 1;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main(process.argv.slice(2)).then(code => { process.exitCode = code; }).catch(error => {
    console.error("desktop-webview-smoke:", error.message);
    process.exitCode = 1;
  });
}
