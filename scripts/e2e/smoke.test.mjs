// scripts/e2e/smoke.test.mjs —— 只测 cloud-smoke.mjs 自身的可计算部分（不真起 xuanyu-cloud；
// 真起服务由 m0.sh 里的 node scripts/e2e/cloud-smoke.mjs 负责）。
// 用法：node --test scripts/e2e/smoke.test.mjs
import assert from "node:assert/strict";
import { createServer } from "node:net";
import { test } from "node:test";

import {
  CONTRACT_OPERATIONS,
  EXPECTATIONS,
  NEGATIVE_PROBES,
  RESERVED_PORTS,
  buildReport,
  checkCoverage,
  exitCodeFor,
  parseFlags,
  pickFreePort,
  portIsFree,
  readContract,
  sleep,
  validateExpectations,
} from "./cloud-smoke.mjs";

test("契约 66 个 operation 与期望表一一对应（无缺/无多/无重）", () => {
  const { operations } = readContract(new URL("../..", import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1"));
  assert.equal(CONTRACT_OPERATIONS, 66);
  assert.equal(operations.length, CONTRACT_OPERATIONS);
  const coverage = checkCoverage(operations, EXPECTATIONS);
  assert.equal(coverage.contractCount, CONTRACT_OPERATIONS);
  assert.deepEqual(coverage.missing, []);
  assert.deepEqual(coverage.extra, []);
  assert.deepEqual(coverage.duplicates, []);
});

test("期望表自洽：分类固定，且类→状态码/code 固定", () => {
  assert.deepEqual(validateExpectations(EXPECTATIONS), []);
  const allowed = ["public", "auth", "external", "standalone", "admin-blocked", "validation"];
  for (const expectation of EXPECTATIONS) assert.ok(allowed.includes(expectation.cls), expectation.op);
  const count = (cls) => EXPECTATIONS.filter((e) => e.cls === cls).length;
  assert.deepEqual(
    [count("public"), count("auth"), count("external"), count("standalone"), count("admin-blocked"), count("validation")],
    [3, 27, 23, 6, 5, 2],
  );
  const externalCodes = new Set(EXPECTATIONS.filter((e) => e.cls === "external").map((e) => e.code));
  assert.deepEqual(
    [...externalCodes].sort(),
    ["ACCOUNT_MERGE_UNAVAILABLE", "AUTH_THROTTLE_UNAVAILABLE", "EMAIL_AUTH_DISABLED", "OAUTH_NOT_CONFIGURED", "ORDER_STORAGE_UNAVAILABLE", "PAYMENT_NOT_CONFIGURED"],
  );
});

test("负向探针覆盖 404 与 405", () => {
  assert.equal(NEGATIVE_PROBES.length, 2);
  assert.deepEqual(NEGATIVE_PROBES.map((p) => [p.method, p.status, p.code]), [
    ["GET", 404, "NOT_FOUND"],
    ["DELETE", 405, "METHOD_NOT_ALLOWED"],
  ]);
});

test("parseFlags：默认值、显式覆盖与非法输入", () => {
  const defaults = parseFlags([]);
  assert.equal(defaults.port, null);
  assert.equal(defaults.timeoutMs, 20000);
  assert.equal(defaults.build, "auto");
  assert.equal(defaults.help, false);
  assert.equal(defaults.writeReport, false);
  assert.equal(parseFlags(["--write-report"]).writeReport, true);
  assert.equal(parseFlags(["--port", "18000", "--timeout", "5000", "--build"]).port, 18000);
  assert.equal(parseFlags(["--timeout", "5000"]).timeoutMs, 5000);
  assert.equal(parseFlags(["--build"]).build, "force");
  assert.equal(parseFlags(["--no-build"]).build, "never");
  assert.equal(parseFlags(["--help"]).help, true);
  assert.throws(() => parseFlags(["--port", "0"]), /--port/);
  assert.throws(() => parseFlags(["--port", "99999"]), /--port/);
  assert.throws(() => parseFlags(["--timeout", "10"]), /--timeout/);
  assert.throws(() => parseFlags(["--nope"]), /未知参数/);
});

test("pickFreePort 避开默认服务端口且端口可用", async () => {
  assert.deepEqual(RESERVED_PORTS, [8088, 8090, 8091, 8092, 18090]);
  const port = await pickFreePort();
  assert.ok(Number.isInteger(port) && port > 0 && port < 65536, String(port));
  assert.ok(!RESERVED_PORTS.includes(port), String(port));
  assert.equal(await portIsFree(port, 2000), true);
});

test("portIsFree 对监听中的端口返回 false，关闭后返回 true", async () => {
  const server = createServer();
  const port = await new Promise((done, fail) => {
    server.once("error", fail);
    server.listen(0, "127.0.0.1", () => done(server.address().port));
  });
  try {
    assert.equal(await portIsFree(port, 1500), false);
  } finally {
    await new Promise((done) => server.close(done));
  }
  await sleep(50);
  assert.equal(await portIsFree(port, 3000), true);
});

test("buildReport 汇总 totals/byClass，exitCodeFor 只在全绿且端口释放时返回 0", () => {
  const state = {
    port: 12345,
    contractCount: 38,
    durationMs: 42,
    notFound: { ok: true },
    methodNotAllowed: { ok: true },
    portReleased: true,
    results: [
      { op: "GET /api/v1/health", cls: "public", ok: true },
      { op: "GET /api/v1/me", cls: "auth", ok: true },
      { op: "POST /api/v1/charts/calculate", cls: "external", ok: false },
    ],
  };
  const report = buildReport(state);
  assert.equal(report.contract.operations, 38);
  assert.equal(report.totals.total, 3);
  assert.equal(report.totals.pass, 2);
  assert.equal(report.totals.fail, 1);
  assert.deepEqual(report.byClass.auth, { total: 1, pass: 1, fail: 0 });
  assert.deepEqual(report.byClass.external, { total: 1, pass: 0, fail: 1 });
  assert.equal(report.checks.portReleased, true);
  assert.equal(exitCodeFor(report), 1);

  const green = buildReport({ ...state, contractCount: 2, results: state.results.slice(0, 2).map((row) => ({ ...row, ok: true })) });
  assert.equal(green.totals.fail, 0);
  assert.equal(exitCodeFor(green), 0);
  assert.equal(exitCodeFor(buildReport({ ...state, results: green.results })), 1, "incomplete coverage must fail");
  assert.equal(exitCodeFor(buildReport({ ...state, results: green.results, portReleased: false })), 1);
  assert.equal(exitCodeFor(null), 1);
});
