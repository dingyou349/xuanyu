import assert from "node:assert/strict";
import { execFileSync, spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { createReadStream } from "node:fs";
import { lstat, mkdir, mkdtemp, readFile, realpath, rm, writeFile } from "node:fs/promises";
import { createServer } from "node:net";
import { isAbsolute, join, relative, resolve, sep, win32 } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { fileURLToPath } from "node:url";
import { gunzipSync } from "node:zlib";
import { verifyPublicRelease } from "../../deploy/public-web/verify-release.mjs";
import { electionReferenceRecordings, loadElectionReferenceCases } from "./election-reference-cases.mjs";

const root = fileURLToPath(new URL("../../", import.meta.url));
const port = 18196;
const offlineProxyPort = 18197;
const executionBudgetMs = 220000;
const role = "port-" + port;
const base = "http://127.0.0.1:" + port;
const supervisorScript = join(root, "scripts/run-owned.py");
const reactVersion = 'document.querySelector(\'meta[name="horosa-web-release"]\')?.content ?? null';
const natalFile = "web/tests/fixtures/germany-mount-http-reference.json.gz";
const baziFile = "rust/astrostudycn/test-data/backend-bazi-birth-original.json.gz";
const natalSha256 = "f1b423c9806a450ab2b6201a7ea7cb0b27754327100e8bd042b63235e0649d6b";
const baziSha256 = "aefa9c10ce6b3c3b451d7507b0d09904184c0608e2e91762ad9f4a574c770bf4";
export const desktopReplayCount = 44 + electionReferenceRecordings.reduce((count, recording) => count + recording.count, 0);
export const desktopReplayReport = "target/workspace-test-artifacts/release-assurance-desktop-ipc.json";
export const desktopReplaySchema = "horosa-desktop-webview-ipc-v1";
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
  const options = { cwd: root, encoding: "utf8", timeout: 10000, windowsHide: true };
  try { return JSON.parse(execFileSync("pwsh.exe", args, options)); }
  catch (error) {
    if (error.code !== "ENOENT") throw error;
    return JSON.parse(execFileSync("powershell.exe", args, options));
  }
}

function inspectRuntime(supervisorPid) {
  assert.ok(Number.isSafeInteger(supervisorPid) && supervisorPid > 0);
  // Follow the reference recorder's read-only PowerShell process inspection.
  // Process command lines and environment values may contain secrets.
  const query = String.raw`
    $ErrorActionPreference = 'Stop'
    [Console]::OutputEncoding = [Text.UTF8Encoding]::new($false)
    $hosts = @(Get-CimInstance Win32_Process -Filter 'ParentProcessId = ${supervisorPid}' | Where-Object Name -eq 'horosa.exe')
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

async function getJson(path) {
  const response = await fetch(base + path, { redirect: "error", signal: AbortSignal.timeout(3000) });
  assert.equal(response.status, 200, "WebView metadata HTTP status");
  return response.json();
}

async function waitForDesktopPage(pid, report) {
  const deadline = Date.now() + 12000;
  while (Date.now() < deadline) {
    const targets = await getJson("/json/list");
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

async function replay({ evaluate }, report, database) {
  const [natal, bazi, scans] = await Promise.all([
    readReference(natalFile, natalSha256), readReference(baziFile, baziSha256), loadElectionReferenceCases(),
  ]);
  report.webRelease = await evaluate(reactVersion);
  assert.equal(report.webRelease, report.expectedWebRelease, "The embedded Web version differs from the verified Web build");
  async function run(id, command, args, check, { retainReply = true } = {}) {
    const row = { id, command, args };
    report.cases.push(row);
    const reply = await evaluate("(async () => { try { return { resolved: true, value: await " +
      "window.__TAURI_INTERNALS__.invoke(" + JSON.stringify(command) + "," + JSON.stringify(args) +
      ") }; } catch (error) { return { resolved: false, value: String(error) }; } })()");
    try {
      if (retainReply) row.reply = reply;
      await check(reply);
      row.reply = reply;
      row.replySha256 = hash(JSON.stringify(reply));
      row.status = "passed";
      return reply.value;
    } catch (error) {
      row.status = "failed";
      row.issue = error.message.slice(0, 1200);
    }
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
  const chart = await run("astrology/natal", "pc_operation", { request: { version: 1, operation: "astro.chart", params: natal.natal.params } }, reply => {
    const value = resolved(reply);
    assert.deepStrictEqual(Object.keys(value).sort(), ["coreVersion", "input", "operation", "receivedAt", "response", "version"]);
    assert.equal(value.version, 1);
    assert.equal(value.operation, "astro.chart");
    assert.equal(value.coreVersion, "horosa-rust-pc-0.3");
    assert.ok(!Number.isNaN(Date.parse(value.receivedAt)));
    assert.deepStrictEqual(json(value.input), json(natal.natal.params));
    assert.deepStrictEqual(json(value.response), json({ ResultCode: 0, Result: value.response.Result }));
    assert.deepStrictEqual(referenceChart(value.response.Result), referenceChart(natal.natal.result));
  });
  report.references = [{ file: natalFile, sha256: natalSha256, commit: natal.commit },
    { file: baziFile, sha256: baziSha256 }, ...electionReferenceRecordings];
  for (const row of bazi.cases) {
    const data = row.error ? { ResultCode: row.error.code, Result: row.error.message } : { ResultCode: 0, Result: row.expected };
    await run("bazi/" + row.id, "universal_backend_rpc", { endpoint: "reference/java/bazi/birth", payload: row.request },
      reply => compareRpc(reply, row.error ? 500 : 200, data));
  }
  for (const row of scans) {
    assert.equal(hash(row.requestText), row.requestSha256, row.id);
    assert.equal(hash(row.decodedText), row.decodedSha256, row.id);
    await run(row.id, "universal_backend_rpc", { endpoint: "reference/python" + row.endpoint, payload: JSON.parse(row.requestText) },
      reply => compareRpc(reply, row.httpStatus, JSON.parse(row.decodedText)));
  }
  const initial = await run("archives/initial", "local_storage_request", { method: "GET", path: "/archives" }, async reply => {
    const value = resolved(reply);
    assert.equal(value.status, 200);
    assert.ok(Array.isArray(value.data.items) && !value.data.items.length, "Expected an empty local archive list");
    assert.ok((await lstat(database)).isFile() && await realpath(database) === database, "Local database is outside the probe directory");
  }, { retainReply: false });
  if (initial && chart?.response?.Result) {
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

async function digestFile(path) {
  const digest = createHash("sha256");
  for await (const bytes of createReadStream(path)) digest.update(bytes);
  return digest.digest("hex");
}

async function main([flag, expectedHash, ...other]) {
  assert.equal(process.platform, "win32", "Desktop WebView smoke requires Windows");
  assert.ok(flag === "--sha256" && /^[0-9a-f]{64}$/.test(expectedHash) && !other.length,
    "Supply --sha256 with the hidden Windows candidate executable hash");
  const executionDeadline = Date.now() + executionBudgetMs;
  const workspace = await realpath(root);
  const target = await realpath(join(workspace, "target"));
  assert.equal(target, join(workspace, "target"), "Unexpected native build directory");
  const executable = await realpath(join(target, "debug/horosa.exe"));
  const expectedPath = join(target, "debug/horosa.exe");
  assert.equal(win32.normalize(executable).toLowerCase(), win32.normalize(expectedPath).toLowerCase());
  const sha256 = await digestFile(executable);
  assert.equal(sha256, expectedHash, "The Windows diagnostic executable has changed");
  const web = await verifyPublicRelease({ root: join(workspace, "web/dist"), candidate: true });
  // The supervisor reclaims its previous job and checks the port before launch.
  await checkPortFree(offlineProxyPort);

  const expectedOutput = join(target, "workspace-test-artifacts");
  await mkdir(expectedOutput).catch(error => { if (error.code !== "EEXIST") throw error; });
  const outputRoot = await realpath(expectedOutput);
  assert.equal(outputRoot, expectedOutput, "Unexpected probe output directory");
  const output = join(workspace, desktopReplayReport);
  try { assert.ok((await lstat(output)).isFile(), "WebView report is not a regular file"); }
  catch (error) { if (error.code !== "ENOENT") throw error; }
  const fixture = await mkdtemp(join(outputRoot, "desktop-webview-"));
  const dataDirectory = join(fixture, "storage");
  const report = { schema: desktopReplaySchema, startedAt: new Date().toISOString(), executable, sha256,
    expectedWebRelease: web.version, checkedWebFiles: web.count, port, cases: [] };
  let browser;
  let child;
  let closed;
  try {
    await mkdir(dataDirectory);
    const env = { ...process.env, HOROSA_DATA_DIR: dataDirectory,
      HOROSA_XUANSHI_DATA_DIR: join(root, "rust/horosa-core/resources/xuanshi"),
      WEBVIEW2_USER_DATA_FOLDER: join(fixture, "profile"),
      WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS: "--remote-debugging-port=" + port +
        " --remote-debugging-address=127.0.0.1 --disable-background-networking --proxy-server=http://127.0.0.1:" +
        offlineProxyPort + " --proxy-bypass-list=*.localhost;localhost;127.0.0.1",
    };
    child = spawn("python.exe", [supervisorScript, "--replace", role, "--", executable], {
      cwd: root, env, stdio: ["ignore", "inherit", "inherit"], windowsHide: true,
    });
    closed = new Promise(resolve => child.once("close", (code, signal) => resolve({ code, signal })));
    await new Promise((resolve, reject) => { child.once("spawn", resolve); child.once("error", reject); });
    const expected = { supervisorPid: child.pid, executable, sha256, port };
    const deadline = Date.now() + 30000;
    let observation = null;
    while (Date.now() < deadline && child.exitCode === null && !observation) {
      observation = inspectRuntime(child.pid);
      if (!observation) await delay(250);
    }
    assert.ok(observation, "The owned WebView2 did not start");
    verifyDesktopIdentity(observation, expected);
    report.before = observation;
    const page = await waitForDesktopPage(observation.host.pid, report);
    delete report.targetIssue;
    delete report.observedPages;
    report.browserVersion = await getJson("/json/version");
    browser = await connect(page, executionDeadline);
    const windowVisible = await browser.evaluate('window.__TAURI_INTERNALS__.invoke("plugin:window|is_visible", { label: "main" })');
    assert.equal(windowVisible, false, "Build the hidden desktop smoke variant before replay");
    await replay(browser, report, join(dataDirectory, "horosa.db"));
    report.after = inspectRuntime(child.pid);
    assert.deepStrictEqual(report.after, report.before, "WebView process identity changed during replay");
  } catch (error) {
    report.error = error.message;
  } finally {
    browser?.socket.close();
    try {
      if (child?.pid && child.exitCode === null) {
        execFileSync("python.exe", [supervisorScript, "--replace", role, "--", process.execPath, "-e", ""],
          { cwd: root, timeout: 20000, windowsHide: true });
      }
      if (closed) {
        report.exit = await Promise.race([closed, delay(6000, null, { ref: false })]);
        assert.ok(report.exit, "The Windows WebView supervisor did not exit");
      }
      await checkPortFree(port);
      if (report.before) verifyRuntimeStopped(report.before);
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
  report.passed = report.cases.filter(row => row.status === "passed").length;
  report.failed = report.cases.length - report.passed;
  report.required = desktopReplayCount;
  report.ok = !report.error && report.passed === report.required && !report.failed && report.cleanupConfirmed && report.exit?.code === 0;
  const bytes = JSON.stringify(report, null, 2) + "\n";
  await writeFile(output, bytes);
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
