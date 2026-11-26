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
  const executable = "C:\\workspace\\horosa-mobile\\target\\debug\\horosa.exe";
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

test("the Windows gate requires explicit opt-in and complete matching proof", async () => {
  const { runDesktopWebviewGate, validateDesktopResult } = await import("../reference-test-workflow/adapters/desktop-webview.mjs");
  const sha256 = "a".repeat(64);
  assert.equal((await runDesktopWebviewGate({})).status, "blocked");
  const report = { schema: "horosa-desktop-webview-ipc-v1", sha256, webRelease: "c".repeat(24), expectedWebRelease: "c".repeat(24),
    ok: true, passed: 785, failed: 0, required: 785, cleanupConfirmed: true };
  assert.equal(validateDesktopResult(report, sha256).passed, 785);
  for (const changed of [{ sha256: "b".repeat(64) }, { passed: 784 }, { failed: 1 }, { cleanupConfirmed: false }, { ok: false },
    { webRelease: "dev" }, { webRelease: "d".repeat(24) }]) {
    assert.throws(() => validateDesktopResult({ ...report, ...changed }, sha256));
  }
});
