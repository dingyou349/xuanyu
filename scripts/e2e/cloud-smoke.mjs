#!/usr/bin/env node
/**
 * 云边缘端到端冒烟（只起 backend/cloud-go 的 xuanyu-cloud --standalone 一个进程，不依赖 PostgreSQL/Spring/旧核心）。
 *
 * 为什么不是影子对拍：shadow-parity 要同时起 Spring + 旧核心（重、脏、不可日常跑）；
 * 本脚本只验证 xuanyu-cloud 对 docs/contract/openapi.v1.json 的**契约级**行为：
 *   ① 公开且无需外部依赖 → 200 + 关键键；
 *   ② 需要鉴权 → 401 UNAUTHORIZED（不是 500/404）；
 *   ③ 需要外部依赖（存储 / 支付）但未配置 → 503 + 指定 code（不是超时）；
 *   ④ 仅在接库或 legacy proxy 下提供的操作 → 501 NOT_IMPLEMENTED（standalone 边界明确拒绝，不是 500）。
 * 另加两条负向探针：未知路径 → 404 NOT_FOUND；已知路径用错方法 → 405 METHOD_NOT_ALLOWED。
 *
 * 用法：
 *   node scripts/e2e/cloud-smoke.mjs                 # 二进制过期则先 go build，跑完 kill 并断言端口释放
 *   node scripts/e2e/cloud-smoke.mjs --timeout 30000 --port 18091 --no-build
 * 退出码：0 = 41 条 + 2 条负向探针全绿；1 = 任一 FAIL / 启动失败 / 端口未释放。
 */
import { spawn, spawnSync } from "node:child_process";
import { connect, createServer } from "node:net";
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

export const CONTRACT_RELATIVE_PATH = "docs/contract/openapi.v1.json";
export const CONTRACT_OPERATIONS = 66;
export const RESERVED_PORTS = [8088, 8090, 8091, 8092, 18090];
export const DEFAULT_TIMEOUT_MS = 20000;
export const FIXED_JWT_SECRET = "e2e-cloud-smoke-secret-0123456789abcdef";
export const REPORT_RELATIVE_PATH = ".artifacts/e2e/cloud-smoke.json";
export const BINARY_RELATIVE_PATH = process.platform === "win32" ? ".artifacts/e2e/xuanyu-cloud.exe" : ".artifacts/e2e/xuanyu-cloud";
export const HTTP_METHODS = ["GET", "POST", "PUT", "PATCH", "DELETE"];

/**
 * 外部依赖/存储未配置时的允许 503 code。
 */
export const ALLOWED_EXTERNAL_CODES = [
  "ACCOUNT_MERGE_UNAVAILABLE",
  "AUTH_THROTTLE_UNAVAILABLE",
  "CORE_NOT_CONFIGURED",
  "EMAIL_AUTH_DISABLED",
  "OAUTH_NOT_CONFIGURED",
  "ORDER_STORAGE_UNAVAILABLE",
  "PAYMENT_NOT_CONFIGURED",
  "PC_SOURCE_NOT_CONFIGURED",
];

const MINIMAL_HEALTH = { status: true, version: true };
const MINIMAL_CALCULATE = {
  kind: "bazi",
  name: "e2e-smoke",
  params: { date: "1990-01-01", time: "12:00:00", zone: "+08:00", latitude: 30, longitude: 120, gender: "male" },
};

/**
 * 66 条逐条期望。key = "METHOD /api/v1/..."（OpenAPI 模板形态，{id} 保留）。
 * cls: public(200) / auth(401) / external(503) / standalone(501) / validation(400)。
 */
export const EXPECTATIONS = [
  { op: "GET /api/v1/health", cls: "public", status: 200, keys: ["status", "apiVersion", "coreVersion", "coreConfigured"] },
  { op: "GET /api/v1/auth/email/status", cls: "public", status: 200, keys: ["enabled"] },
  { op: "GET /api/v1/auth/oauth/providers", cls: "public", status: 200, keys: ["githubLinked", "providers"] },
  { op: "GET /api/v1/modules", cls: "standalone", status: 501, code: "NOT_IMPLEMENTED" },
  { op: "GET /api/v1/products", cls: "external", status: 503, code: "ORDER_STORAGE_UNAVAILABLE" },

  { op: "GET /api/v1/me", cls: "auth", status: 401, code: "UNAUTHORIZED" },
  { op: "GET /api/v1/me/avatar", cls: "auth", status: 401, code: "UNAUTHORIZED" },
  { op: "PATCH /api/v1/me/avatar", cls: "auth", status: 401, code: "UNAUTHORIZED" },
  { op: "GET /api/v1/me/entitlements", cls: "auth", status: 401, code: "UNAUTHORIZED" },
  { op: "GET /api/v1/orders", cls: "auth", status: 401, code: "UNAUTHORIZED" },
  { op: "POST /api/v1/orders", cls: "auth", status: 401, code: "UNAUTHORIZED" },
  { op: "GET /api/v1/orders/{id}", cls: "auth", status: 401, code: "UNAUTHORIZED" },
  { op: "POST /api/v1/orders/{id}/pay", cls: "auth", status: 401, code: "UNAUTHORIZED" },
  { op: "POST /api/v1/orders/{id}/sync", cls: "auth", status: 401, code: "UNAUTHORIZED" },
  { op: "POST /api/v1/auth/password", cls: "auth", status: 401, code: "UNAUTHORIZED" },
  { op: "POST /api/v1/auth/username", cls: "auth", status: 401, code: "UNAUTHORIZED" },
  { op: "POST /api/v1/auth/account/merge/preview", cls: "external", status: 503, code: "ACCOUNT_MERGE_UNAVAILABLE" },
  { op: "POST /api/v1/auth/account/merge/confirm", cls: "external", status: 503, code: "ACCOUNT_MERGE_UNAVAILABLE" },
  { op: "POST /api/v1/auth/email/code", cls: "external", status: 503, code: "EMAIL_AUTH_DISABLED" },
  { op: "POST /api/v1/auth/email/complete", cls: "external", status: 503, code: "EMAIL_AUTH_DISABLED" },
  { op: "POST /api/v1/auth/logout", cls: "auth", status: 401, code: "UNAUTHORIZED" },
  {
    op: "POST /api/v1/auth/login",
    cls: "external",
    status: 503,
    code: "AUTH_THROTTLE_UNAVAILABLE",
    payload: { email: "e2e-smoke@example.invalid", password: "not-the-password" },
  },
  ...["discord", "github", "google", "linuxdo", "qq"].flatMap((provider) => [
    { op: `GET /api/v1/auth/oauth/${provider}/callback`, cls: "external", status: 503, code: "OAUTH_NOT_CONFIGURED" },
    { op: `POST /api/v1/auth/oauth/${provider}/start`, cls: "external", status: 503, code: "OAUTH_NOT_CONFIGURED" },
    { op: `POST /api/v1/auth/oauth/${provider}/finish`, cls: "external", status: 503, code: "OAUTH_NOT_CONFIGURED" },
  ]),
  { op: "GET /api/v1/charts", cls: "auth", status: 401, code: "UNAUTHORIZED" },
  { op: "POST /api/v1/charts", cls: "auth", status: 401, code: "UNAUTHORIZED" },
  { op: "GET /api/v1/charts/summaries", cls: "auth", status: 401, code: "UNAUTHORIZED" },
  { op: "GET /api/v1/charts/{id}", cls: "auth", status: 401, code: "UNAUTHORIZED" },
  { op: "PATCH /api/v1/charts/{id}", cls: "auth", status: 401, code: "UNAUTHORIZED" },
  { op: "DELETE /api/v1/charts/{id}", cls: "auth", status: 401, code: "UNAUTHORIZED" },
  { op: "GET /api/v1/ai/status", cls: "auth", status: 401, code: "UNAUTHORIZED" },
  { op: "GET /api/v1/ai/conversations", cls: "auth", status: 401, code: "UNAUTHORIZED" },
  { op: "POST /api/v1/ai/conversations/{id}", cls: "auth", status: 401, code: "UNAUTHORIZED" },
  { op: "POST /api/v1/ai/chat/stream", cls: "auth", status: 401, code: "UNAUTHORIZED" },
  { op: "GET /api/v1/ai/analyses", cls: "auth", status: 401, code: "UNAUTHORIZED" },
  { op: "POST /api/v1/ai/analyses", cls: "auth", status: 401, code: "UNAUTHORIZED" },
  { op: "GET /api/v1/ai/analyses/{id}", cls: "auth", status: 401, code: "UNAUTHORIZED" },
  { op: "DELETE /api/v1/ai/analyses/{id}", cls: "auth", status: 401, code: "UNAUTHORIZED" },
  { op: "POST /api/v1/ai/preview", cls: "auth", status: 401, code: "UNAUTHORIZED" },
  { op: "GET /api/v1/admin/users", cls: "admin-blocked", status: 404, code: "NOT_FOUND" },
  { op: "PATCH /api/v1/admin/users/{id}", cls: "admin-blocked", status: 404, code: "NOT_FOUND" },
  { op: "GET /api/v1/admin/orders", cls: "admin-blocked", status: 404, code: "NOT_FOUND" },
  { op: "POST /api/v1/admin/orders/{id}/refund", cls: "admin-blocked", status: 404, code: "NOT_FOUND" },
  { op: "POST /api/v1/admin/products", cls: "admin-blocked", status: 404, code: "NOT_FOUND" },

  { op: "POST /api/v1/charts/calculate", cls: "standalone", status: 501, code: "NOT_IMPLEMENTED", payload: MINIMAL_CALCULATE },
  {
    op: "POST /api/v1/predict/pd",
    cls: "standalone",
    status: 501,
    code: "NOT_IMPLEMENTED",
    payload: { date: "2024-01-01", time: "12:00:00", zone: "+08:00", latitude: 30, longitude: 120 },
  },
  {
    op: "POST /api/v1/predict/native",
    cls: "standalone",
    status: 501,
    code: "NOT_IMPLEMENTED",
    payload: {
      endpoint: "astro_predictive_native",
      method: "primary_direction",
      params: { date: "1990-01-01", time: "12:00:00", zone: "+08:00", latitude: 30, longitude: 120 },
    },
  },
  {
    op: "POST /api/v1/pc/operations",
    cls: "standalone",
    status: 501,
    code: "NOT_IMPLEMENTED",
    payload: { version: 1, operation: "calendar.jdn-date", params: { jdn: 2451545, zone: "+08:00" } },
  },
  { op: "POST /api/v1/payments/alipay/notify", cls: "external", status: 503, code: "PAYMENT_NOT_CONFIGURED" },
  { op: "POST /api/v1/payments/wechat/notify", cls: "external", status: 503, code: "PAYMENT_NOT_CONFIGURED" },
  { op: "GET /api/v1/pc-source/release", cls: "standalone", status: 501, code: "NOT_IMPLEMENTED" },

  { op: "POST /api/v1/auth/register", cls: "validation", status: 400, code: "INVALID_INPUT" },
  { op: "POST /api/v1/auth/refresh", cls: "validation", status: 400, code: "INVALID_INPUT" },
];

export const NEGATIVE_PROBES = [
  { name: "unknown path", method: "GET", path: "/api/v1/e2e-smoke-not-a-route", status: 404, code: "NOT_FOUND" },
  { name: "method not allowed", method: "DELETE", path: "/api/v1/orders", status: 405, code: "METHOD_NOT_ALLOWED" },
];

// ------------------------------------------------------------------ 纯函数（供 smoke.test.mjs 直接测）

export function readContract(root) {
  const file = join(root, CONTRACT_RELATIVE_PATH);
  const spec = JSON.parse(readFileSync(file, "utf8"));
  const operations = [];
  for (const [path, item] of Object.entries(spec.paths || {})) {
    for (const method of HTTP_METHODS) {
      const key = method.toLowerCase();
      if (item && item[key]) operations.push({ method, path, operationId: item[key].operationId || "" });
    }
  }
  operations.sort((a, b) => (a.method + " " + a.path).localeCompare(b.method + " " + b.path));
  return { spec, operations };
}

export function contractKeys(operations) {
  return operations.map((o) => o.method + " " + o.path);
}

/** 覆盖率闸：契约与期望表必须一一对应，多一条/少一条都算漂移。 */
export function checkCoverage(operations, expectations) {
  const contract = contractKeys(operations);
  const declared = expectations.map((e) => e.op);
  const seen = new Set();
  const duplicates = [];
  for (const key of declared) {
    if (seen.has(key)) duplicates.push(key);
    seen.add(key);
  }
  const missing = contract.filter((key) => !seen.has(key));
  const extra = declared.filter((key) => !contract.includes(key));
  return { contractCount: contract.length, declaredCount: declared.length, missing, extra, duplicates };
}

/** 期望表自洽：类 → 状态码/code 集合必须匹配（防手滑把 401 写成 200）。 */
export function validateExpectations(expectations) {
  const problems = [];
  for (const e of expectations) {
    if (e.cls === "public" && e.status !== 200) problems.push(e.op + ": public 必须期望 200");
    if (e.cls === "auth" && (e.status !== 401 || e.code !== "UNAUTHORIZED")) problems.push(e.op + ": auth 必须期望 401 UNAUTHORIZED");
    if (e.cls === "standalone" && (e.status !== 501 || e.code !== "NOT_IMPLEMENTED")) problems.push(e.op + ": standalone 必须期望 501 NOT_IMPLEMENTED");
    if (e.cls === "admin-blocked" && (e.status !== 404 || e.code !== "NOT_FOUND")) problems.push(e.op + ": admin-blocked 必须期望 404 NOT_FOUND");
    if (e.cls === "validation" && (e.status !== 400 || e.code !== "INVALID_INPUT")) problems.push(e.op + ": validation 必须期望 400 INVALID_INPUT");
    if (e.cls === "external") {
      if (e.status !== 503) problems.push(e.op + ": external 必须期望 503");
      if (!ALLOWED_EXTERNAL_CODES.includes(e.code)) problems.push(e.op + ": external code 不在允许集合内: " + String(e.code));
    }
    if (!["public", "auth", "external", "standalone", "admin-blocked", "validation"].includes(e.cls)) problems.push(e.op + ": 未知分类 " + String(e.cls));
  }
  return problems;
}

export function parseFlags(argv) {
  const flags = { port: null, timeoutMs: DEFAULT_TIMEOUT_MS, build: "auto", help: false, writeReport: false };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === "--port") {
      const raw = argv[i + 1];
      const value = Number(raw);
      if (!Number.isInteger(value) || value < 1 || value > 65535) throw new Error("--port 需要 1-65535 的整数，收到 " + String(raw));
      flags.port = value;
      i += 1;
    } else if (arg === "--timeout") {
      const raw = argv[i + 1];
      const value = Number(raw);
      if (!Number.isInteger(value) || value < 1000) throw new Error("--timeout 需要 >=1000 的整数毫秒，收到 " + String(raw));
      flags.timeoutMs = value;
      i += 1;
    } else if (arg === "--build") {
      flags.build = "force";
    } else if (arg === "--no-build") {
      flags.build = "never";
    } else if (arg === "--write-report") {
      flags.writeReport = true;
    } else if (arg === "--help" || arg === "-h") {
      flags.help = true;
    } else {
      throw new Error("未知参数：" + arg);
    }
  }
  return flags;
}

export function sleep(ms) {
  return new Promise((done) => setTimeout(done, ms));
}

/** 向内核要一个空闲端口，并避开 8088/8090/8091/8092/18090。 */
export async function pickFreePort(reserved = RESERVED_PORTS) {
  for (let attempt = 0; attempt < 20; attempt += 1) {
    const port = await new Promise((done, fail) => {
      const server = createServer();
      server.once("error", fail);
      server.listen(0, "127.0.0.1", () => {
        const address = server.address();
        const chosen = address && typeof address === "object" ? address.port : 0;
        server.close(() => done(chosen));
      });
    });
    if (port > 0 && !reserved.includes(port)) return port;
  }
  throw new Error("拿不到空闲端口（20 次都落在保留端口上）");
}

/** 端口是否已释放：能连上 = 还有监听（false）；ECONNREFUSED = 已释放（true）。 */
export async function portIsFree(port, timeoutMs = 1500) {
  return await new Promise((done) => {
    const socket = connect({ port, host: "127.0.0.1" });
    let settled = false;
    const finish = (free) => {
      if (settled) return;
      settled = true;
      socket.destroy();
      done(free);
    };
    socket.setTimeout(timeoutMs);
    socket.once("connect", () => finish(false));
    socket.once("timeout", () => finish(true));
    socket.once("error", (error) => finish(error.code === "ECONNREFUSED" || error.code === "ECONNRESET" || error.code === "EHOSTUNREACH"));
  });
}

export function walkGoFiles(dir) {
  const out = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === "node_modules" || entry.name === ".git") continue;
    const full = join(dir, entry.name);
    if (entry.isDirectory()) out.push(...walkGoFiles(full));
    else if (entry.isFile() && (entry.name.endsWith(".go") || entry.name === "go.mod" || entry.name === "go.sum")) out.push(full);
  }
  return out;
}

export function distNeedsBuild(root) {
  const bin = join(root, BINARY_RELATIVE_PATH);
  if (!existsSync(bin)) return true;
  const binTime = statSync(bin).mtimeMs;
  const srcDir = join(root, "backend/cloud-go");
  if (!existsSync(srcDir)) return true;
  return walkGoFiles(srcDir).some((file) => statSync(file).mtimeMs > binTime);
}

export function buildCloudGo(root) {
  const goExe = process.platform === "win32" ? "go.exe" : "go";
  const outBin = join(root, BINARY_RELATIVE_PATH);
  mkdirSync(join(root, ".artifacts/e2e"), { recursive: true });
  const result = spawnSync(goExe, ["-C", join(root, "backend/cloud-go"), "build", "-o", outBin, "./cmd/xuanyu-cloud"], {
    cwd: root,
    encoding: "utf8",
    shell: false,
  });
  if (result.error || result.status !== 0) {
    const detail = [result.error ? String(result.error.message) : "", result.stderr || "", result.stdout || ""].join("\n").trim();
    throw new Error("cloud-go build 失败：\n" + detail.slice(-2000));
  }
  return true;
}

export function childEnv(root, port) {
  const env = {
    ...process.env,
    PORT: String(port),
    HOST: "127.0.0.1",
    XUANYU_BIND_ADDRESS: "127.0.0.1",
    XUANYU_PORT: String(port),
    XUANYU_PORT_FALLBACK: "off",
    NODE_ENV: "test",
    XUANYU_JWT_SECRET: FIXED_JWT_SECRET,
    XUANYU_CONTRACT_SPEC: join(root, CONTRACT_RELATIVE_PATH),
  };
  const keep = new Set(["XUANYU_BIND_ADDRESS", "XUANYU_PORT", "XUANYU_PORT_FALLBACK", "XUANYU_JWT_SECRET", "XUANYU_CONTRACT_SPEC"]);
  // 只清「外部依赖 / 本地数据库」相关键：standalone/external 契约断言不依赖本地环境变量。
  for (const key of Object.keys(env)) {
    if ((key.startsWith("XUANYU_") && !keep.has(key)) || key.startsWith("PG") || key === "DATABASE_URL") delete env[key];
  }
  return env;
}

async function waitForHealth(base, timeoutMs, child, stderrBuffer, spawnError) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (spawnError()) throw new Error("xuanyu-cloud 启动失败：" + spawnError().message);
    if (child.exitCode !== null || child.signalCode !== null) {
      throw new Error("xuanyu-cloud 启动即退出（code=" + String(child.exitCode) + "）；stderr 尾部：\n" + tail(stderrBuffer()));
    }
    try {
      const response = await fetch(base + "/api/v1/health", { signal: AbortSignal.timeout(1000) });
      if (response.ok) return true;
    } catch {
      // 还没起来：继续等
    }
    await sleep(150);
  }
  throw new Error("等 /api/v1/health 超时（" + String(timeoutMs) + "ms）；stderr 尾部：\n" + tail(stderrBuffer()));
}

export function tail(text, lines = 20) {
  const all = String(text || "").trimEnd().split("\n");
  return all.slice(Math.max(0, all.length - lines)).join("\n");
}

function summarizeBody(text) {
  const raw = String(text || "").trim();
  if (raw.length <= 160) return raw;
  return raw.slice(0, 157) + "...";
}

/** 单条断言：状态码 + 期望 code + （200 时）关键键。返回 {ok, detail, actual}。 */
export function assertResult(expectation, probe) {
  const details = [];
  let ok = true;
  if (probe.status !== expectation.status) {
    ok = false;
    details.push("状态 " + String(probe.status) + " != " + String(expectation.status));
  }
  if (expectation.code && probe.code !== expectation.code) {
    ok = false;
    details.push("code " + String(probe.code) + " != " + String(expectation.code));
  }
  if (expectation.array && !Array.isArray(probe.body)) {
    ok = false;
    details.push("响应不是数组");
  }
  if (expectation.keys && Array.isArray(expectation.keys)) {
    const actual = probe.body && typeof probe.body === "object" && !Array.isArray(probe.body) ? Object.keys(probe.body) : [];
    const missingKeys = expectation.keys.filter((key) => !actual.includes(key));
    if (missingKeys.length > 0) {
      ok = false;
      details.push("缺关键键 " + missingKeys.join(","));
    }
  }
  if (probe.error) {
    ok = false;
    details.push("请求异常 " + String(probe.error));
  }
  return { ok, detail: details.join("; "), actual: probe };
}

async function probeOperation(base, method, path, payload, timeoutMs) {
  const url = base + path.replace(/\{[^}]+\}/g, "00000000-0000-0000-0000-000000000001");
  const init = { method, headers: {}, signal: AbortSignal.timeout(timeoutMs) };
  if (method !== "GET") {
    init.headers["content-type"] = "application/json";
    init.body = JSON.stringify(payload === undefined ? {} : payload);
  }
  try {
    const response = await fetch(url, init);
    const text = await response.text();
    let body = null;
    try {
      body = JSON.parse(text);
    } catch {
      body = null;
    }
    return { status: response.status, body, code: body && typeof body === "object" && !Array.isArray(body) ? body.code || null : null, raw: summarizeBody(text) };
  } catch (error) {
    return { status: 0, body: null, code: null, raw: summarizeBody(String(error && error.message ? error.message : error)), error: String(error && error.message ? error.message : error) };
  }
}

export function buildReport(state) {
  const results = state.results || [];
  const failed = results.filter((row) => !row.ok).length;
  const byClass = {};
  for (const row of results) {
    const key = row.cls;
    if (!byClass[key]) byClass[key] = { total: 0, pass: 0, fail: 0 };
    byClass[key].total += 1;
    if (row.ok) byClass[key].pass += 1;
    else byClass[key].fail += 1;
  }
  return {
    generatedAt: new Date().toISOString(),
    durationMs: state.durationMs || 0,
    port: state.port || null,
    contract: { path: CONTRACT_RELATIVE_PATH, operations: state.contractCount || 0 },
    totals: { total: results.length, pass: results.length - failed, fail: failed },
    byClass,
    checks: { notFound: state.notFound || null, methodNotAllowed: state.methodNotAllowed || null, portReleased: state.portReleased === true },
    results,
    environment: { node: process.version, platform: process.platform, jwtSecret: "fixed-test-value" },
  };
}

export function exitCodeFor(report) {
  if (!report) return 1;
  if (!report.contract.operations || report.totals.total !== report.contract.operations) return 1;
  if (report.totals.fail > 0) return 1;
  if (!report.checks.portReleased) return 1;
  if (!report.checks.notFound || !report.checks.notFound.ok) return 1;
  if (!report.checks.methodNotAllowed || !report.checks.methodNotAllowed.ok) return 1;
  return 0;
}

function printHelp() {
  console.log("用法：node scripts/e2e/cloud-smoke.mjs [--port N] [--timeout MS] [--build|--no-build] [--write-report]");
  console.log("  --port N     固定端口（默认由内核随机分配，且避开 8088/8090/8091/8092/18090）");
  console.log("  --timeout MS 启动与单请求超时（默认 " + String(DEFAULT_TIMEOUT_MS) + "ms）");
  console.log("  --build      强制 go build xuanyu-cloud；--no-build 跳过构建（默认：二进制过期才构建）");
  console.log("  --write-report  写入 .artifacts/e2e/cloud-smoke.json（默认不写）");
}

async function run(argv) {
  const root = resolve(fileURLToPath(new URL("../..", import.meta.url)));
  const flags = parseFlags(argv);
  if (flags.help) {
    printHelp();
    return 0;
  }
  const started = Date.now();
  const { operations } = readContract(root);
  const coverage = checkCoverage(operations, EXPECTATIONS);
  const problems = validateExpectations(EXPECTATIONS);
  if (coverage.contractCount !== CONTRACT_OPERATIONS) {
    console.error("FAIL 契约 operation 数 " + String(coverage.contractCount) + " != " + String(CONTRACT_OPERATIONS) + "（" + CONTRACT_RELATIVE_PATH + " 变了？先复审期望表）");
    return 1;
  }
  if (coverage.missing.length || coverage.extra.length || coverage.duplicates.length) {
    if (coverage.missing.length) console.error("FAIL 期望表缺 " + coverage.missing.length + " 条：" + coverage.missing.join(", "));
    if (coverage.extra.length) console.error("FAIL 期望表多 " + coverage.extra.length + " 条：" + coverage.extra.join(", "));
    if (coverage.duplicates.length) console.error("FAIL 期望表重复：" + coverage.duplicates.join(", "));
    return 1;
  }
  if (problems.length) {
    for (const problem of problems) console.error("FAIL " + problem);
    return 1;
  }

  let buildState = "skipped-fresh";
  try {
    if (flags.build === "force" || (flags.build === "auto" && distNeedsBuild(root))) {
      buildState = "built";
      console.log("== build xuanyu-cloud binary（Go）");
      buildCloudGo(root);
    }
  } catch (error) {
    console.error("FAIL 构建失败：" + String(error && error.message ? error.message : error));
    return 1;
  }
  const entry = join(root, BINARY_RELATIVE_PATH);
  if (!existsSync(entry)) {
    console.error("FAIL 缺产物：" + entry + "（可先运行 pnpm cloud:build 或不带 --no-build）");
    return 1;
  }

  const port = flags.port || (await pickFreePort());
  if (RESERVED_PORTS.includes(port)) {
    console.error("FAIL 拒绝使用保留端口 " + String(port) + "（8088/8090/8091/8092/18090）");
    return 1;
  }
  if (!(await portIsFree(port))) {
    console.error("FAIL 指定端口已被占用：" + String(port));
    return 1;
  }
  const base = "http://127.0.0.1:" + String(port);
  console.log("== xuanyu-cloud e2e smoke：port=" + String(port) + "，契约 " + String(CONTRACT_OPERATIONS) + " 条，build=" + buildState);

  let stderrBuffer = "";
  // On Windows the foreground supervisor owns the whole test process tree.
  const command = process.platform === "win32" ? "python.exe" : entry;
  const args = process.platform === "win32"
    ? [join(root, "scripts/run-owned.py"), "--replace", `port-${port}`, "--", entry, "--standalone"]
    : ["--standalone"];
  const child = spawn(command, args, { cwd: root, env: childEnv(root, port), stdio: ["ignore", "pipe", "pipe"] });
  let launchError = null;
  child.on("error", (error) => { launchError = error; });
  child.stdout.on("data", () => {});
  child.stderr.on("data", (chunk) => {
    stderrBuffer += String(chunk);
    if (stderrBuffer.length > 20000) stderrBuffer = stderrBuffer.slice(-20000);
  });

  const results = [];
  let notFound = null;
  let methodNotAllowed = null;
  let portReleased = false;
  const report = {
    results,
    port,
    contractCount: coverage.contractCount,
    durationMs: 0,
    notFound,
    methodNotAllowed,
    portReleased,
  };
  let exitCode = 1;
  try {
    await waitForHealth(base, flags.timeoutMs, child, () => stderrBuffer, () => launchError);
    for (const expectation of EXPECTATIONS) {
      const [method, path] = expectation.op.split(" ");
      const probe = await probeOperation(base, method, path, expectation.payload, flags.timeoutMs);
      const verdict = assertResult(expectation, probe);
      results.push({ op: expectation.op, cls: expectation.cls, ok: verdict.ok, detail: verdict.detail, status: probe.status, code: probe.code, raw: probe.raw });
      const line = (verdict.ok ? "PASS " : "FAIL ") + expectation.op + "  " + String(probe.status) + (probe.code ? " " + probe.code : "") + (verdict.ok ? "" : "  <- " + verdict.detail);
      console.log(line);
    }
    for (const negative of NEGATIVE_PROBES) {
      const probe = await probeOperation(base, negative.method, negative.path, undefined, flags.timeoutMs);
      const ok = probe.status === negative.status && probe.code === negative.code;
      const detail = ok ? "" : "状态 " + String(probe.status) + "/" + String(probe.code) + " != " + String(negative.status) + "/" + String(negative.code);
      const row = { name: negative.name, ok, detail, status: probe.status, code: probe.code, raw: probe.raw };
      if (negative.name === "unknown path") notFound = row;
      else methodNotAllowed = row;
      console.log((ok ? "PASS " : "FAIL ") + "[" + negative.name + "] " + negative.method + " " + negative.path + "  " + String(probe.status) + (probe.code ? " " + probe.code : "") + (ok ? "" : "  <- " + detail));
    }
  } catch (error) {
    console.error("FAIL " + String(error && error.message ? error.message : error));
    if (stderrBuffer.trim()) console.error("---- xuanyu-cloud stderr 尾部 ----\n" + tail(stderrBuffer));
    exitCode = 1;
  } finally {
    if (!launchError && child.exitCode === null && child.signalCode === null) {
      await new Promise((done) => {
        const timer = setTimeout(() => { if (child.exitCode === null && child.signalCode === null) child.kill("SIGKILL"); }, 5000);
        child.once("exit", () => { clearTimeout(timer); done(); });
        child.kill("SIGTERM");
      });
    }
    if (buildState === "built") {
      try { rmSync(entry, { force: true }); } catch { /* ignore */ }
    }
    // 端口释放：SIGTERM 后内核回收需要一点时间，最多等 3s
    const deadline = Date.now() + 3000;
    while (Date.now() < deadline) {
      portReleased = await portIsFree(port);
      if (portReleased) break;
      await sleep(100);
    }
    console.log((portReleased ? "PASS " : "FAIL ") + "[port released] " + String(port) + (portReleased ? "" : "  仍可连接（进程未退出？）"));
  }

  report.results = results;
  report.notFound = notFound;
  report.methodNotAllowed = methodNotAllowed;
  report.portReleased = portReleased;
  report.durationMs = Date.now() - started;
  const finalReport = buildReport(report);
  if (flags.writeReport) {
    const reportPath = join(root, REPORT_RELATIVE_PATH);
    mkdirSync(join(root, ".artifacts/e2e"), { recursive: true });
    writeFileSync(reportPath, JSON.stringify(finalReport, null, 2) + "\n");
  }

  const byClass = finalReport.byClass;
  const classLine = Object.keys(byClass).sort().map((key) => key + " " + String(byClass[key].pass) + "/" + String(byClass[key].total)).join("  ");
  console.log("");
  console.log("汇总：" + String(finalReport.totals.pass) + "/" + String(finalReport.totals.total) + " 通过  " + classLine);
  console.log("负向探针：404 " + (notFound && notFound.ok ? "PASS" : "FAIL") + " / 405 " + (methodNotAllowed && methodNotAllowed.ok ? "PASS" : "FAIL") + "；端口释放 " + (portReleased ? "PASS" : "FAIL"));
  console.log((flags.writeReport ? "报告：" + REPORT_RELATIVE_PATH : "未写报告") + "（" + String(finalReport.durationMs) + "ms）");
  exitCode = exitCodeFor(finalReport);
  console.log(exitCode === 0 ? "cloud e2e smoke: OK" : "cloud e2e smoke: FAIL");
  return exitCode;
}

const isDirect = process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href;
if (isDirect) {
  run(process.argv.slice(2)).then(
    (code) => {
      process.exitCode = code;
    },
    (error) => {
      console.error("FAIL " + String(error && error.stack ? error.stack : error));
      process.exitCode = 1;
    },
  );
}
