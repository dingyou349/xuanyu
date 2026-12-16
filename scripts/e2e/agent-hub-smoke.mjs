#!/usr/bin/env node
/**
 * 灵枢智能体中枢（Agent Hub）全栈端到端冒烟脚本（零新增 npm 依赖）。
 *
 * 使用 Node 内置 fetch / http / WebSocket（Node 26+）与系统原装 msedge.exe / chrome.exe
 * 原生 CDP（--remote-debugging-port）驱动：
 *   - --mode=mock：在隔离临时目录启动 Mock OpenAI SSE 上游 + xuanyu-cloud --standalone
 *     （Windows 下通过 scripts/run-owned.py 托管，绝不触碰 .data/ 或生产库 horosa），
 *     验证 /api/v2/ai/agent/plan（6 大维度 + 400 校验）、/api/v2/ai/agent/turn
 *     （SSE phase/delta/synthesis/followups/[DONE]、信封剥离、确定性兜底、401/400/502 延迟提交不变量），
 *     并在存在 web/dist 或指定 --with-browser / --web-url 时执行 1440x900 & 375x812 CDP 浏览器检查。
 *   - --mode=live：只读安全连接本地已运行的 http://127.0.0.1:5173 与 http://127.0.0.1:8091，
 *     校验 .data/ 前后零改动，并在 1440x900 与 375x812 下执行浏览器控制台零报错、零横向溢出、
 *     文案合规与 DOM/截图留证（写入临时目录或 --evidence-dir）。
 *
 * 用法：
 *   node scripts/e2e/agent-hub-smoke.mjs --mode=mock --backend-only
 *   node scripts/e2e/agent-hub-smoke.mjs --mode=mock
 *   node scripts/e2e/agent-hub-smoke.mjs --mode=live --evidence-dir <dir>
 */
import { spawn, spawnSync } from "node:child_process";
import { createServer as createHttpServer } from "node:http";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { extname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import {
  BINARY_RELATIVE_PATH,
  CONTRACT_RELATIVE_PATH,
  FIXED_JWT_SECRET,
  RESERVED_PORTS,
  buildCloudGo,
  distNeedsBuild,
  pickFreePort,
  portIsFree,
  sleep,
  tail,
} from "./cloud-smoke.mjs";

const ROOT = resolve(fileURLToPath(new URL("../..", import.meta.url)));

const BROWSER_CANDIDATES = process.platform === "win32"
  ? [
      process.env.CHROME_PATH,
      process.env.EDGE_PATH,
      "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
      "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe",
      "C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe",
      "C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe",
    ].filter(Boolean)
  : [
      process.env.CHROME_PATH,
      process.env.EDGE_PATH,
      "/usr/bin/google-chrome",
      "/usr/bin/chromium",
      "/usr/bin/chromium-browser",
      "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
      "/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge",
    ].filter(Boolean);

const FORBIDDEN_USER_COPY = [
  "凭据",
  "接口",
  "未取数",
  "PC端",
  "PC 宿主",
  "原版引擎",
  "源码工作台",
  "退化方案",
  "窗口回传",
  "无需确认码",
];

const MIME_TYPES = {
  ".html": "text/html; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".mjs": "application/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".woff2": "font/woff2",
  ".woff": "font/woff",
  ".wasm": "application/wasm",
};

export function parseFlags(argv) {
  const flags = {
    mode: "mock",
    backendOnly: false,
    withBrowser: false,
    webUrl: null,
    apiUrl: null,
    evidenceDir: null,
    timeoutMs: 30000,
    build: "auto",
    help: false,
  };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === "--mode=mock" || arg === "--mode=live") {
      flags.mode = arg.slice(7);
    } else if (arg === "--mode") {
      const next = argv[++i];
      if (next !== "mock" && next !== "live") {
        throw new Error(`--mode 仅支持 mock 或 live，收到: ${String(next)}`);
      }
      flags.mode = next;
    } else if (arg === "--backend-only") {
      flags.backendOnly = true;
    } else if (arg === "--with-browser") {
      flags.withBrowser = true;
    } else if (arg.startsWith("--web-url=")) {
      flags.webUrl = arg.slice(10);
    } else if (arg === "--web-url") {
      flags.webUrl = argv[++i];
    } else if (arg.startsWith("--api-url=")) {
      flags.apiUrl = arg.slice(10);
    } else if (arg === "--api-url") {
      flags.apiUrl = argv[++i];
    } else if (arg.startsWith("--evidence-dir=")) {
      flags.evidenceDir = arg.slice(15);
    } else if (arg === "--evidence-dir") {
      flags.evidenceDir = argv[++i];
    } else if (arg.startsWith("--timeout=")) {
      flags.timeoutMs = Number(arg.slice(10));
    } else if (arg === "--timeout") {
      flags.timeoutMs = Number(argv[++i]);
    } else if (arg === "--build") {
      flags.build = "force";
    } else if (arg === "--no-build") {
      flags.build = "never";
    } else if (arg === "--help" || arg === "-h") {
      flags.help = true;
    } else {
      throw new Error(`未知参数: ${arg}`);
    }
  }
  if (!Number.isInteger(flags.timeoutMs) || flags.timeoutMs < 1000) {
    throw new Error(`--timeout 需要 >=1000 的整数毫秒，收到 ${String(flags.timeoutMs)}`);
  }
  if (flags.backendOnly && flags.withBrowser) {
    throw new Error("--backend-only 与 --with-browser 互斥");
  }
  return flags;
}

export function findBrowserExecutable(candidates = BROWSER_CANDIDATES) {
  for (const candidate of candidates) {
    if (candidate && existsSync(candidate)) return candidate;
  }
  return null;
}

export function snapshotDataDir(root = ROOT) {
  const dataRoot = join(root, ".data");
  const snapshot = new Map();
  if (!existsSync(dataRoot)) return snapshot;
  const walk = (dir, relBase) => {
    const entries = readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name));
    for (const entry of entries) {
      const abs = join(dir, entry.name);
      const rel = relBase ? `${relBase}/${entry.name}` : entry.name;
      if (entry.isDirectory()) {
        snapshot.set(`${rel}/`, { type: "dir" });
        walk(abs, rel);
      } else {
        const st = statSync(abs);
        snapshot.set(rel, { type: "file", size: st.size, mtimeMs: st.mtimeMs });
      }
    }
  };
  walk(dataRoot, "");
  return snapshot;
}

export function diffDataSnapshots(before, after) {
  const diffs = [];
  for (const [key, prev] of before.entries()) {
    const next = after.get(key);
    if (!next) {
      diffs.push(`deleted: ${key}`);
    } else if (prev.type === "file" && (prev.size !== next.size || prev.mtimeMs !== next.mtimeMs)) {
      diffs.push(`modified: ${key} (size ${prev.size}->${next.size}, mtime ${prev.mtimeMs}->${next.mtimeMs})`);
    }
  }
  for (const key of after.keys()) {
    if (!before.has(key)) diffs.push(`created: ${key}`);
  }
  return diffs;
}

/** Parse SSE text stream into typed events without external deps. */
export function parseSSEFrames(rawText) {
  const normalized = String(rawText || "").replace(/\r\n/g, "\n");
  const blocks = normalized.split("\n\n");
  const frames = [];
  for (const block of blocks) {
    if (!block.trim()) continue;
    let event = "message";
    const dataLines = [];
    for (const line of block.split("\n")) {
      if (line.startsWith(":")) continue;
      if (line.startsWith("event:")) {
        event = line.slice(6).trim();
      } else if (line.startsWith("data:")) {
        dataLines.push(line.slice(5).trimStart());
      }
    }
    if (dataLines.length === 0) continue;
    const data = dataLines.join("\n");
    let json = null;
    if (data !== "[DONE]") {
      try {
        json = JSON.parse(data);
      } catch {
        json = null;
      }
    }
    frames.push({ event, data, json });
  }
  return frames;
}

function assert(cond, message) {
  if (!cond) throw new Error(message);
}

function startMockOpenAIServer() {
  return new Promise((resolveStart, rejectStart) => {
    const server = createHttpServer((req, res) => {
      if (req.method === "GET" && req.url === "/v1/models") {
        res.writeHead(200, { "content-type": "application/json" });
        res.end(JSON.stringify({ object: "list", data: [{ id: "deepseek-chat", object: "model" }] }));
        return;
      }
      if (req.method === "POST" && req.url === "/v1/chat/completions") {
        const chunks = [];
        req.on("data", (c) => chunks.push(c));
        req.on("end", () => {
          let parsed = {};
          try {
            parsed = JSON.parse(Buffer.concat(chunks).toString("utf8"));
          } catch {
            res.writeHead(400, { "content-type": "application/json" });
            res.end(JSON.stringify({ error: { message: "bad json" } }));
            return;
          }
          const messages = Array.isArray(parsed.messages) ? parsed.messages : [];
          const lastUser = [...messages].reverse().find((m) => m && m.role === "user");
          const prompt = String(lastUser?.content || "");

          if (prompt.includes("__MOCK_UPSTREAM_502__")) {
            res.writeHead(502, { "content-type": "application/json" });
            res.end(JSON.stringify({ error: { message: "mock upstream 502 failure" } }));
            return;
          }

          if (prompt.includes("__MOCK_DELAYED_EMPTY__")) {
            res.writeHead(200, {
              "content-type": "text/event-stream; charset=utf-8",
              "cache-control": "no-store",
            });
            res.write(`data: ${JSON.stringify({ choices: [{ delta: {} }] })}\n\n`);
            res.write("data: [DONE]\n\n");
            res.end();
            return;
          }

          res.writeHead(200, {
            "content-type": "text/event-stream; charset=utf-8",
            "cache-control": "no-store",
          });

          if (prompt.includes("__MOCK_MISSING_ENVELOPE__")) {
            res.write(
              `data: ${JSON.stringify({
                choices: [{ delta: { content: "这是无信封的真实流式回复，用于校验确定性合成兜底。" } }],
              })}\n\n`,
            );
            res.write(`data: ${JSON.stringify({ choices: [{ delta: {}, finish_reason: "stop" }] })}\n\n`);
            res.write("data: [DONE]\n\n");
            res.end();
            return;
          }

          const envelopePayload = JSON.stringify({
            synthesis: [
              {
                id: "mock-syn-1",
                title: "多维合参结论",
                summary: "四柱八字与紫微斗数均指向稳中求进。",
                consensus: ["日主得令，流年官星清透"],
                divergence: ["短期注意节奏把控"],
                badges: [
                  { key: "bazi", label: "四柱八字", status: "computed", kind: "bazi" },
                  { key: "ziwei", label: "紫微斗数", status: "computed", kind: "ziwei" },
                ],
                kind: "multi_synthesis",
              },
            ],
            followups: [
              "下半年哪个月最适合推进关键决策？",
              "切换紫微斗数看看官禄宫细节如何？",
              "有哪些日常趋避建议可以参考？",
            ],
          });

          const sseChunks = [
            "## 多维合参研判\n\n从四柱八字与紫微斗数来看，",
            "你下半年整体呈稳步向好之势。<<<XUANYU_",
            `AGENT_JSON>>>${envelopePayload}<<<END_XUANYU_`,
            "AGENT_JSON>>>",
          ];
          for (const content of sseChunks) {
            res.write(`data: ${JSON.stringify({ choices: [{ delta: { content } }] })}\n\n`);
          }
          res.write(`data: ${JSON.stringify({ choices: [{ delta: {}, finish_reason: "stop" }] })}\n\n`);
          res.write("data: [DONE]\n\n");
          res.end();
        });
        return;
      }
      res.writeHead(404, { "content-type": "application/json" });
      res.end(JSON.stringify({ error: { message: "not found" } }));
    });
    server.once("error", rejectStart);
    server.listen(0, "127.0.0.1", () => {
      const addr = server.address();
      resolveStart({ server, port: addr.port, baseUrl: `http://127.0.0.1:${addr.port}` });
    });
  });
}

function startStaticAndApiProxyServer(distDir, apiBaseUrl) {
  return new Promise((resolveStart, rejectStart) => {
    const server = createHttpServer(async (req, res) => {
      const urlPath = (req.url || "/").split("?")[0];
      if (urlPath.startsWith("/api/")) {
        try {
          const reqChunks = [];
          for await (const chunk of req) reqChunks.push(chunk);
          const body = reqChunks.length ? Buffer.concat(reqChunks) : undefined;
          const headers = { ...req.headers };
          delete headers.host;
          const upstream = await fetch(`${apiBaseUrl}${req.url}`, {
            method: req.method,
            headers,
            body: req.method === "GET" || req.method === "HEAD" ? undefined : body,
          });
          // Standalone mock xuanyu-cloud runs without Postgres SystemStore, so /api/v2/ai/mode
          // returns 503; serve legacy admission mode in the mock static/API proxy so the UI exercises
          // the live server model path (/api/v1/ai/status + /api/v2/ai/agent/plan + /turn).
          if (req.method === "GET" && urlPath === "/api/v2/ai/mode" && upstream.status === 503) {
            res.writeHead(200, { "content-type": "application/json", "cache-control": "no-store" });
            res.end(JSON.stringify({ mode: "legacy", paused: false }));
            return;
          }
          const outHeaders = {};
          upstream.headers.forEach((v, k) => {
            if (k.toLowerCase() !== "transfer-encoding") outHeaders[k] = v;
          });
          if (urlPath.startsWith("/api/v2/ai/agent/") && upstream.status >= 400) {
            const errBuf = Buffer.from(await upstream.arrayBuffer());
            console.log(`DIAG [proxy] ${req.method} ${req.url} -> ${upstream.status} req=${(body ? body.toString("utf8") : "").slice(0, 600)} resp=${errBuf.toString("utf8").slice(0, 400)}`);
            res.writeHead(upstream.status, outHeaders);
            res.end(errBuf);
            return;
          }
          res.writeHead(upstream.status, outHeaders);
          if (!upstream.body) {
            res.end();
            return;
          }
          const reader = upstream.body.getReader();
          while (true) {
            const { done, value } = await reader.read();
            if (done) break;
            res.write(Buffer.from(value));
          }
          res.end();
        } catch (err) {
          res.writeHead(502, { "content-type": "application/json" });
          res.end(JSON.stringify({ code: "PROXY_ERROR", message: String(err?.message || err) }));
        }
        return;
      }

      const rel = urlPath === "/" ? "index.html" : urlPath.replace(/^\/+/, "");
      let filePath = resolve(distDir, rel);
      if (!filePath.startsWith(resolve(distDir)) || !existsSync(filePath) || statSync(filePath).isDirectory()) {
        filePath = resolve(distDir, "index.html");
      }
      const ext = extname(filePath).toLowerCase();
      res.writeHead(200, { "content-type": MIME_TYPES[ext] || "application/octet-stream" });
      res.end(readFileSync(filePath));
    });
    server.once("error", rejectStart);
    server.listen(0, "127.0.0.1", () => {
      const addr = server.address();
      resolveStart({ server, port: addr.port, baseUrl: `http://127.0.0.1:${addr.port}` });
    });
  });
}

function buildIsolatedCloudEnv(port, mockOpenAIBaseUrl, tmpRoot) {
  const endpointFile = join(tmpRoot, "xuanyu-cloud-endpoint.json");
  const cloudDriveRoot = join(tmpRoot, "clouddrive");
  mkdirSync(cloudDriveRoot, { recursive: true });
  const keep = new Set(["PATH", "Path", "SYSTEMROOT", "SystemRoot", "COMSPEC", "ComSpec", "TEMP", "TMP", "USERPROFILE", "HOME", "HOMEDRIVE", "HOMEPATH", "PATHEXT", "WINDIR", "windir", "APPDATA", "LOCALAPPDATA", "NUMBER_OF_PROCESSORS", "OS", "PROCESSOR_ARCHITECTURE"]);
  const env = {};
  for (const [k, v] of Object.entries(process.env)) {
    if (keep.has(k)) env[k] = v;
  }
  return {
    ...env,
    NODE_ENV: "test",
    XUANYU_NODE_ENV: "test",
    XUANYU_BIND_ADDRESS: "127.0.0.1",
    XUANYU_PORT: String(port),
    XUANYU_PORT_FALLBACK: "off",
    XUANYU_JWT_SECRET: FIXED_JWT_SECRET,
    XUANYU_CONTRACT_SPEC: join(ROOT, CONTRACT_RELATIVE_PATH),
    XUANYU_ENDPOINT_FILE: endpointFile,
    XUANYU_CLOUD_DRIVE_ROOT: cloudDriveRoot,
    XUANYU_DEV_MEMORY_AUTH: "1",
    XUANYU_USERNAME_ENABLED: "true",
    XUANYU_EMAIL_ENABLED: "false",
    XUANYU_AI_BASE_URL: `${mockOpenAIBaseUrl}/v1`,
    XUANYU_AI_ALLOWED_HTTP_BASE_URL: `${mockOpenAIBaseUrl}/v1`,
    XUANYU_AI_API_KEY: "sk-mock-agent-hub-smoke",
    XUANYU_AI_MODEL: "deepseek-chat",
    XUANYU_AI_PROVIDER_LABEL: "MockOpenAI",
  };
}

function spawnOwned(executable, args, options = {}) {
  const { replaceKey = null, cwd = ROOT, env = process.env } = options;
  if (process.platform === "win32") {
    const ownedArgs = [join(ROOT, "scripts", "run-owned.py")];
    if (replaceKey) ownedArgs.push("--replace", replaceKey);
    ownedArgs.push("--stop-on-stdin-close", "--", executable, ...args);
    return spawn("python.exe", ownedArgs, { cwd, env, stdio: ["pipe", "pipe", "pipe"] });
  }
  return spawn(executable, args, { cwd, env, stdio: ["pipe", "pipe", "pipe"] });
}

async function stopOwnedChild(child) {
  if (!child || child.exitCode !== null || child.signalCode !== null) return;
  await new Promise((done) => {
    let settled = false;
    const finish = () => {
      if (settled) return;
      settled = true;
      done();
    };
    const timer = setTimeout(() => {
      if (child.exitCode === null && child.signalCode === null) {
        try {
          child.kill("SIGKILL");
        } catch {
          /* ignore */
        }
      }
      finish();
    }, 5000);
    child.once("exit", () => {
      clearTimeout(timer);
      finish();
    });
    try {
      if (child.stdin && !child.stdin.destroyed) child.stdin.end();
    } catch {
      /* ignore */
    }
    if (process.platform !== "win32") {
      try {
        child.kill("SIGTERM");
      } catch {
        /* ignore */
      }
    }
  });
}

async function pickSafePort() {
  for (let i = 0; i < 20; i += 1) {
    const port = await pickFreePort(RESERVED_PORTS);
    if (port >= 10000 && port !== 10080) return port;
  }
  return await pickFreePort(RESERVED_PORTS);
}

async function waitForHealth(baseUrl, timeoutMs, child, getStderr, getLaunchErr) {
  const deadline = Date.now() + timeoutMs;
  let lastError = "none";
  while (Date.now() < deadline) {
    const launchErr = getLaunchErr();
    if (launchErr) throw new Error(`xuanyu-cloud 启动失败: ${launchErr.message}`);
    if (child.exitCode !== null || child.signalCode !== null) {
      throw new Error(`xuanyu-cloud 启动即退出 (code=${String(child.exitCode)})\n${tail(getStderr())}`);
    }
    try {
      const resp = await fetch(`${baseUrl}/api/v1/health`, { signal: AbortSignal.timeout(1500) });
      if (resp.ok) return;
      lastError = `HTTP ${resp.status}`;
    } catch (err) {
      lastError = String(err?.cause?.code || err?.message || err);
    }
    await sleep(150);
  }
  throw new Error(`等待 /api/v1/health 超时 (${timeoutMs}ms, lastProbe=${lastError})\n${tail(getStderr())}`);
}

async function runMockBackendChecks(apiBaseUrl, timeoutMs) {
  const results = [];
  const record = (name, ok, detail = "") => {
    results.push({ name, ok, detail });
    console.log(`${ok ? "PASS" : "FAIL"} [backend] ${name}${detail ? ` — ${detail}` : ""}`);
    if (!ok) throw new Error(`Backend check failed [${name}]: ${detail}`);
  };

  // 1. Register ephemeral user in dev-memory standalone mode
  const regResp = await fetch(`${apiBaseUrl}/api/v1/auth/register`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ username: "e2ehubuser", password: "Password123!" }),
    signal: AbortSignal.timeout(timeoutMs),
  });
  const regBody = await regResp.json();
  record(
    "auth/register (dev memory)",
    regResp.status === 200 && typeof regBody.accessToken === "string" && regBody.accessToken.length > 20,
    `status=${regResp.status}`,
  );
  const accessToken = regBody.accessToken;

  // 2. /api/v2/ai/agent/plan across all 6 core dimensions + validation errors
  const planDimensions = [
    {
      name: "dim1: comprehensive_natal",
      req: { query: "帮我全面看看性格天赋、事业和感情", hasSelfProfile: true, hasPartnerProfile: false },
      expectIntent: "comprehensive_natal",
      expectMode: "multi_synthesis",
      expectTech: "bazi",
    },
    {
      name: "dim2: annual_luck",
      req: { query: "我今年2026年运势如何？什么时候有转折？", hasSelfProfile: true, hasPartnerProfile: false },
      expectIntent: "annual_luck",
      expectMode: "multi_synthesis",
      expectTech: "dayun",
    },
    {
      name: "dim3: relationship (single)",
      req: { query: "我的正缘什么时候来？近期桃花运怎么样？", hasSelfProfile: true, hasPartnerProfile: false },
      expectIntent: "relationship",
      expectMode: "multi_synthesis",
      expectTech: "ziwei",
    },
    {
      name: "dim3b: relationship (partner synastry)",
      req: { query: "我和对象合盘怎么样？", hasSelfProfile: true, hasPartnerProfile: true },
      expectIntent: "relationship",
      expectMode: "multi_synthesis",
      expectTech: "relative",
      expectStage: "synastry",
    },
    {
      name: "dim4: career_wealth",
      req: { query: "适合跳槽还是创业？正财偏财哪个强？", hasSelfProfile: true, hasPartnerProfile: false },
      expectIntent: "career_wealth",
      expectMode: "multi_synthesis",
      expectTech: "bazi",
    },
    {
      name: "dim5: divination (qimen)",
      req: { query: "起一卦问这次合作能成吗？失物往哪找？", hasSelfProfile: false, hasPartnerProfile: false },
      expectIntent: "divination",
      expectMode: "instant_divination",
      expectTech: "qimen",
    },
    {
      name: "dim6: election (calendar/zeri)",
      req: { query: "下周哪天适合搬家、签约、开业？", hasSelfProfile: false, hasPartnerProfile: false },
      expectIntent: "election",
      expectMode: "election_scan",
      expectTech: "huangli",
      expectStage: "calendar",
    },
  ];

  for (const tc of planDimensions) {
    const r = await fetch(`${apiBaseUrl}/api/v2/ai/agent/plan`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(tc.req),
      signal: AbortSignal.timeout(timeoutMs),
    });
    const body = await r.json();
    const techs = Array.isArray(body.recommendedTechniques) ? body.recommendedTechniques.map((t) => t.key) : [];
    const ok =
      r.status === 200 &&
      body.intent === tc.expectIntent &&
      body.serviceMode === tc.expectMode &&
      techs.includes(tc.expectTech) &&
      (!tc.expectStage || body.primaryStageKind === tc.expectStage) &&
      Array.isArray(body.followupHints) &&
      body.followupHints.length >= 2;
    record(
      `plan ${tc.name}`,
      ok,
      `status=${r.status} intent=${body.intent} stage=${body.primaryStageKind} techs=[${techs.join(",")}]`,
    );
  }

  for (const bad of [
    { label: "empty query", body: { query: "" }, expectStatus: 400 },
    { label: "whitespace query", body: { query: "   " }, expectStatus: 400 },
    { label: "unknown field", body: { query: "今年运势", extraUnknown: 1 }, expectStatus: 400 },
    { label: "oversized query >2000 runes", body: { query: "运".repeat(2001) }, expectStatus: 400 },
  ]) {
    const r = await fetch(`${apiBaseUrl}/api/v2/ai/agent/plan`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(bad.body),
      signal: AbortSignal.timeout(timeoutMs),
    });
    record(`plan invalid (${bad.label})`, r.status === bad.expectStatus, `status=${r.status}`);
  }

  // 3. /api/v2/ai/agent/turn valid SSE stream + envelope strip
  const validTurnPayload = {
    messages: [{ role: "user", content: "请结合八字与紫微看看下半年事业走势" }],
    agentContext: {
      intent: "annual_luck",
      intentLabel: "流年与运限推演",
      serviceMode: "multi_synthesis",
      primaryStageKind: "bazi",
      subject: { displayName: "测试命主", hasBirth: true, gender: "male", birthSummary: "1990-05-18" },
      groundedFacts: [
        {
          key: "bazi",
          label: "四柱八字",
          status: "computed",
          summary: "日主甲木，食伤生财",
          sourceSignature: "sig-bazi-e2e",
          kind: "bazi",
        },
        {
          key: "ziwei",
          label: "紫微斗数",
          status: "computed",
          summary: "官禄宫天机化禄",
          sourceSignature: "sig-ziwei-e2e",
          kind: "ziwei",
        },
      ],
      requestedDimensions: ["bazi", "ziwei"],
    },
  };

  {
    const r = await fetch(`${apiBaseUrl}/api/v2/ai/agent/turn`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        authorization: `Bearer ${accessToken}`,
      },
      body: JSON.stringify(validTurnPayload),
      signal: AbortSignal.timeout(timeoutMs),
    });
    const raw = await r.text();
    const frames = parseSSEFrames(raw);
    const phase = frames.find((f) => f.event === "agent" && f.json?.type === "phase");
    const synthesis = frames.find((f) => f.event === "agent" && f.json?.type === "synthesis");
    const followups = frames.find((f) => f.event === "agent" && f.json?.type === "followups");
    const done = frames.find((f) => f.data === "[DONE]");
    const visibleText = frames
      .filter((f) => f.event === "message" && f.json?.choices?.[0]?.delta?.content)
      .map((f) => f.json.choices[0].delta.content)
      .join("");
    const noLeak =
      !visibleText.includes("<<<XUANYU_AGENT_JSON>>>") && !visibleText.includes("<<<END_XUANYU_AGENT_JSON>>>");
    record(
      "turn valid SSE + envelope strip",
      r.status === 200 &&
        (r.headers.get("content-type") || "").includes("text/event-stream") &&
        Boolean(phase) &&
        visibleText.includes("稳步向好") &&
        noLeak &&
        Array.isArray(synthesis?.json?.cards) &&
        synthesis.json.cards.length >= 1 &&
        Array.isArray(followups?.json?.items) &&
        followups.json.items.length === 3 &&
        Boolean(done),
      `status=${r.status} frames=${frames.length} visibleLen=${visibleText.length}`,
    );
  }

  // 4. /api/v2/ai/agent/turn missing envelope -> deterministic fallback
  {
    const payload = {
      ...validTurnPayload,
      messages: [{ role: "user", content: "__MOCK_MISSING_ENVELOPE__ 请研判" }],
    };
    const r = await fetch(`${apiBaseUrl}/api/v2/ai/agent/turn`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        authorization: `Bearer ${accessToken}`,
      },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(timeoutMs),
    });
    const frames = parseSSEFrames(await r.text());
    const synthesis = frames.find((f) => f.event === "agent" && f.json?.type === "synthesis");
    const followups = frames.find((f) => f.event === "agent" && f.json?.type === "followups");
    record(
      "turn missing-envelope deterministic fallback",
      r.status === 200 &&
        Array.isArray(synthesis?.json?.cards) &&
        synthesis.json.cards.length >= 1 &&
        Array.isArray(followups?.json?.items) &&
        followups.json.items.length === 3,
      `cards=${synthesis?.json?.cards?.length ?? 0} followups=${followups?.json?.items?.length ?? 0}`,
    );
  }

  // 5. Expired/invalid Bearer MUST return 401 (never silent fallback to trial)
  {
    const r = await fetch(`${apiBaseUrl}/api/v2/ai/agent/turn`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        authorization: "Bearer invalid.expired.jwt",
      },
      body: JSON.stringify({
        ...validTurnPayload,
        trial: { device: "AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA", token: "tok" },
      }),
      signal: AbortSignal.timeout(timeoutMs),
    });
    const body = await r.json();
    record("turn invalid Bearer -> 401 (no trial fallback)", r.status === 401 && body.code === "UNAUTHORIZED", `status=${r.status} code=${body.code}`);
  }

  // 6. Invalid turn payload -> 400 INVALID_INPUT
  {
    const r = await fetch(`${apiBaseUrl}/api/v2/ai/agent/turn`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        authorization: `Bearer ${accessToken}`,
      },
      body: JSON.stringify({ messages: [] }),
      signal: AbortSignal.timeout(timeoutMs),
    });
    const body = await r.json();
    record("turn invalid payload -> 400", r.status === 400 && body.code === "INVALID_INPUT", `status=${r.status} code=${body.code}`);
  }

  // 7. Upstream failure before first output -> non-200 JSON error (delayed-200 invariant)
  {
    const r = await fetch(`${apiBaseUrl}/api/v2/ai/agent/turn`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        authorization: `Bearer ${accessToken}`,
      },
      body: JSON.stringify({
        ...validTurnPayload,
        messages: [{ role: "user", content: "__MOCK_UPSTREAM_502__" }],
      }),
      signal: AbortSignal.timeout(timeoutMs),
    });
    const body = await r.json();
    record(
      "turn upstream 502 before first output (delayed-200 invariant)",
      r.status === 502 && (r.headers.get("content-type") || "").includes("application/json") && Boolean(body.code),
      `status=${r.status} code=${body.code}`,
    );
  }

  // 8. Upstream 200 SSE with zero visible content -> non-200 JSON error (delayed-200 invariant)
  {
    const r = await fetch(`${apiBaseUrl}/api/v2/ai/agent/turn`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        authorization: `Bearer ${accessToken}`,
      },
      body: JSON.stringify({
        ...validTurnPayload,
        messages: [{ role: "user", content: "__MOCK_DELAYED_EMPTY__" }],
      }),
      signal: AbortSignal.timeout(timeoutMs),
    });
    const body = await r.json();
    record(
      "turn upstream empty SSE -> non-200 JSON error (delayed-200 invariant)",
      r.status >= 500 && (r.headers.get("content-type") || "").includes("application/json") && Boolean(body.code),
      `status=${r.status} code=${body.code}`,
    );
  }

  return { results, session: regBody };
}

async function waitUntil(fn, timeoutMs, label) {
  const deadline = Date.now() + timeoutMs;
  let lastVal;
  let lastErr;
  while (Date.now() < deadline) {
    try {
      lastVal = await fn();
      lastErr = null;
      if (lastVal) return lastVal;
    } catch (err) {
      const msg = String(err?.message || err);
      if (
        msg.includes("Inspected target navigated") ||
        msg.includes("Execution context was destroyed") ||
        msg.includes("Cannot find context")
      ) {
        lastErr = msg;
      } else {
        throw err;
      }
    }
    await sleep(200);
  }
  throw new Error(`等待超时 (${timeoutMs}ms): ${label}; last=${JSON.stringify(lastVal)}${lastErr ? ` err=${lastErr}` : ""}`);
}

async function setReactTextareaValue(session, selector, text) {
  return await session.eval(`(() => {
    const el = document.querySelector(${JSON.stringify(selector)});
    if (!el) return false;
    el.focus();
    const setter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')?.set;
    if (setter) setter.call(el, ${JSON.stringify(text)});
    else el.value = ${JSON.stringify(text)};
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
    return el.value === ${JSON.stringify(text)};
  })()`);
}

async function collectHomeProbe(session) {
  return await session.eval(`(() => {
    if (!document.documentElement || !document.body) {
      return { ready: document.readyState || 'loading', hasHub: false, hasStage: false, serviceCardCount: 0, hasTextbox: false, mobileTabs: [], touchViolations: [], forbiddenHits: [], followups: [], synthActions: [], synthBadges: 0, logLen: 0, logExcerpt: '', scrollWidth: 0, innerWidth: window.innerWidth };
    }
    const text = (document.body?.innerText || '').trim();
    const hub = document.querySelector('section[aria-label="灵枢智能体中枢"]');
    const stage = document.querySelector('section[aria-label="实时盘面与观象舞台"]');
    const opening = document.querySelector('section[aria-label="灵枢智能体开场引导"]');
    const cards = Array.from(document.querySelectorAll('[role="group"][aria-label="六大多维命理服务入口"] button'));
    const textbox = document.querySelector('textarea[aria-label="输入研判问题"]');
    const sendBtn = document.querySelector('button[aria-label="发送消息"]');
    const subjectPill = document.querySelector('button[aria-label="切换或编辑命主档案"]');
    const mobileTabs = Array.from(document.querySelectorAll('[role="tablist"][aria-label="对话与实盘切换"] [role="tab"]'));
    const stageTabs = Array.from(document.querySelectorAll('[role="tablist"][aria-label="实盘舞台视图"] [role="tab"]'));
    const activeStageTab = stageTabs.find(t => t.getAttribute('aria-selected') === 'true')?.textContent?.trim() || '';
    const hasChartFrame = Boolean(document.querySelector('.xy-obs-chart-frame'));
    const synthBadges = document.querySelectorAll('[role="group"][aria-label="本轮实算术数徽章"] > *').length;
    const synthActions = Array.from(document.querySelectorAll('[role="group"][aria-label="研判闭环操作"] button')).map(b => b.textContent?.trim() || '');
    const followups = Array.from(document.querySelectorAll('[role="group"][aria-label="智能追问建议"] button')).map(b => b.textContent?.trim() || '');
    const logEl = document.querySelector('div[role="log"][aria-live="polite"]');
    const logText = (logEl?.innerText || '').trim();

    // Measure touch targets on mobile controls (box height OR ::after min-height >= 44px)
    const touchViolations = [];
    const touchTargets = [
      ...mobileTabs,
      ...Array.from(document.querySelectorAll('.xy-dock-item:not([aria-hidden="true"])')),
      ...Array.from(document.querySelectorAll('[role="group"][aria-label="智能追问建议"] button')),
    ];
    for (const el of touchTargets) {
      const rect = el.getBoundingClientRect();
      if (rect.width === 0 && rect.height === 0) continue;
      const afterStyle = getComputedStyle(el, '::after');
      const afterMinH = parseFloat(afterStyle?.minHeight || '0') || 0;
      const effectiveH = Math.max(rect.height, afterMinH);
      if (effectiveH < 43.5) {
        touchViolations.push({ text: (el.textContent || el.getAttribute('aria-label') || '').trim(), h: rect.height, afterMinH });
      }
    }

    const composerRect = textbox ? textbox.getBoundingClientRect() : null;
    return {
      ready: document.readyState,
      title: document.title,
      innerWidth: window.innerWidth,
      innerHeight: window.innerHeight,
      scrollWidth: document.documentElement.scrollWidth,
      hasHub: Boolean(hub),
      hasStage: Boolean(stage),
      hasOpening: Boolean(opening),
      serviceCardTitles: cards.map(c => c.querySelector('span')?.textContent?.trim() || c.textContent?.trim() || '').slice(0, 10),
      serviceCardCount: cards.length,
      hasTextbox: Boolean(textbox),
      textareaValue: textbox?.value || '',
      hasSendBtn: Boolean(sendBtn),
      sendDisabled: sendBtn ? sendBtn.disabled : null,
      sendTitle: sendBtn?.getAttribute('title') || '',
      composerInViewport: Boolean(composerRect && composerRect.bottom <= window.innerHeight + 2 && composerRect.right <= window.innerWidth + 2),
      subjectPillText: subjectPill?.textContent?.trim() || '',
      mobileTabs: mobileTabs.map(t => ({ text: t.textContent?.trim() || '', selected: t.getAttribute('aria-selected') === 'true' })),
      activeStageTab,
      hasChartFrame,
      synthBadges,
      synthActions,
      followups,
      touchViolations,
      logLen: logText.length,
      logExcerpt: logText.slice(0, 400),
      logTail: logText.slice(-400),
      hasSteadyPhrase: logText.includes('稳步向好'),
      alerts: Array.from(document.querySelectorAll('[role="alert"]')).map(el => el.textContent?.trim() || '').filter(Boolean),
      envelopeLeaked: logText.includes('<<<XUANYU_AGENT_JSON>>>') || logText.includes('<<<END_XUANYU_AGENT_JSON>>>'),
      forbiddenHits: ${JSON.stringify(FORBIDDEN_USER_COPY)}.filter(t => text.includes(t)),
      textLen: text.length,
    };
  })()`);
}

class CdpSession {
  constructor(wsUrl) {
    this.wsUrl = wsUrl;
    this.ws = null;
    this.nextId = 1;
    this.pending = new Map();
    this.consoleErrors = [];
    this.pageErrors = [];
  }

  async connect() {
    await new Promise((resolveOpen, rejectOpen) => {
      const ws = new WebSocket(this.wsUrl);
      this.ws = ws;
      ws.addEventListener("open", () => resolveOpen());
      ws.addEventListener("error", (ev) => rejectOpen(new Error(`CDP WebSocket error: ${ev?.message || "unknown"}`)));
      ws.addEventListener("message", (ev) => {
        const msg = JSON.parse(String(ev.data));
        if (typeof msg.id === "number") {
          const entry = this.pending.get(msg.id);
          if (entry) {
            this.pending.delete(msg.id);
            if (msg.error) entry.reject(new Error(`CDP ${entry.method}: ${msg.error.message}`));
            else entry.resolve(msg.result);
          }
          return;
        }
        if (msg.method === "Runtime.exceptionThrown") {
          const text = msg.params?.exceptionDetails?.exception?.description || msg.params?.exceptionDetails?.text || "exception";
          this.pageErrors.push(text);
        } else if (msg.method === "Runtime.consoleAPICalled" && msg.params?.type === "error") {
          const args = (msg.params.args || []).map((a) => a.value ?? a.description ?? "").join(" ");
          this.consoleErrors.push(args);
        }
      });
    });
    await this.send("Page.enable");
    await this.send("Runtime.enable");
  }

  send(method, params = {}) {
    const id = this.nextId++;
    return new Promise((resolveMsg, rejectMsg) => {
      this.pending.set(id, { method, resolve: resolveMsg, reject: rejectMsg });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }

  async eval(expression) {
    const res = await this.send("Runtime.evaluate", {
      expression,
      awaitPromise: true,
      returnByValue: true,
    });
    if (res.exceptionDetails) {
      const detail =
        res.exceptionDetails.exception?.description ||
        res.exceptionDetails.exception?.value ||
        res.exceptionDetails.text ||
        JSON.stringify(res.exceptionDetails);
      throw new Error(`Page eval error: ${detail}`);
    }
    return res.result?.value;
  }

  async close() {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.close();
    }
  }
}

async function waitForCdpReady(cdpPort, timeoutMs) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      const r = await fetch(`http://127.0.0.1:${cdpPort}/json/version`, { signal: AbortSignal.timeout(1000) });
      if (r.ok) return await r.json();
    } catch {
      /* waiting */
    }
    await sleep(150);
  }
  throw new Error(`等待浏览器 CDP (port=${cdpPort}) 超时`);
}

async function runBrowserChecks({ webUrl, evidenceDir, timeoutMs, mode, authSession = null }) {
  const browserExe = findBrowserExecutable();
  assert(browserExe, "未在本机找到可用的 Chrome 或 Edge 可执行文件");
  const cdpPort = await pickSafePort();
  const userDataDir = mkdtempSync(join(tmpdir(), "xuanyu-cdp-profile-"));
  const browserArgs = [
    "--headless=new",
    "--disable-gpu",
    "--no-first-run",
    "--no-default-browser-check",
    `--remote-debugging-port=${cdpPort}`,
    `--user-data-dir=${userDataDir}`,
    "about:blank",
  ];
  const child = spawnOwned(browserExe, browserArgs, { replaceKey: `port-${cdpPort}` });
  let stderrBuf = "";
  child.stderr.on("data", (c) => {
    stderrBuf = (stderrBuf + String(c)).slice(-10000);
  });

  const checks = [];
  const record = (name, ok, detail = "") => {
    checks.push({ name, ok, detail });
    console.log(`${ok ? "PASS" : "FAIL"} [browser] ${name}${detail ? ` — ${detail}` : ""}`);
    if (!ok) throw new Error(`Browser check failed [${name}]: ${detail}`);
  };

  try {
    await waitForCdpReady(cdpPort, timeoutMs);
    const targetRes = await fetch(`http://127.0.0.1:${cdpPort}/json/new?${encodeURIComponent("about:blank")}`, {
      method: "PUT",
    }).catch(async () => await fetch(`http://127.0.0.1:${cdpPort}/json/new?about:blank`));
    const target = await targetRes.json();
    const session = new CdpSession(target.webSocketDebuggerUrl);
    await session.connect();

    try {
      // ── 1. Desktop 1440x900 ──────────────────────────────────────────────
      await session.send("Emulation.setDeviceMetricsOverride", {
        width: 1440,
        height: 900,
        deviceScaleFactor: 1,
        mobile: false,
      });
      await session.send("Emulation.setTouchEmulationEnabled", { enabled: false });

      if (authSession || mode === "mock") {
        await session.send("Page.addScriptToEvaluateOnNewDocument", {
          source: `try {
            ${mode === "mock" ? "window.XUANYU_API_BASE_URL = ''; window.XUANYU_CLOUD_API_BASE_URL = '';" : ""}
            ${authSession ? `localStorage.setItem('xuanyu.session', ${JSON.stringify(JSON.stringify(authSession))}); localStorage.setItem('xuanyu.ai.mode', 'server');` : ""}
          } catch {}`,
        });
      }

      session.consoleErrors.length = 0;
      session.pageErrors.length = 0;

      await session.send("Page.navigate", { url: `${webUrl.replace(/\/+$/, "")}/#home` });

      const desktopInitial = await waitUntil(async () => {
        const p = await collectHomeProbe(session);
        return p.ready === "complete" && p.hasHub && p.hasStage && p.serviceCardCount === 6 && p.hasTextbox ? p : null;
      }, timeoutMs, "desktop #home AgentHubWorkspace & 6 service cards");

      record(
        "desktop-1440x900 opens #home Agent Hub + ObservatoryStageHost + 6 cards",
        desktopInitial.hasHub && desktopInitial.hasStage && desktopInitial.serviceCardCount === 6,
        `cards=[${desktopInitial.serviceCardTitles.join(",")}] stageTab=${desktopInitial.activeStageTab}`,
      );
      record(
        "desktop-1440x900 zero horizontal overflow (initial)",
        desktopInitial.scrollWidth <= desktopInitial.innerWidth + 1,
        `scrollWidth=${desktopInitial.scrollWidth} innerWidth=${desktopInitial.innerWidth}`,
      );
      record(
        "desktop-1440x900 zero forbidden internal copy (initial)",
        desktopInitial.forbiddenHits.length === 0,
        `hits=${JSON.stringify(desktopInitial.forbiddenHits)}`,
      );

      // Submit a query via composer and verify turn + synthesis + followups + right chart stage
      const typed = await setReactTextareaValue(
        session,
        'textarea[aria-label="输入研判问题"]',
        "我今年下半年运势如何？什么时候会出现关键转机？",
      );
      record("desktop-1440x900 composer input accepted", typed);

      await waitUntil(async () => {
        return await session.eval(`(() => {
          const btn = document.querySelector('button[aria-label="发送消息"]');
          if (!btn) return null;
          if (!btn.disabled) return { ok: true };
          return false;
        })()`);
      }, timeoutMs, "send button enabled").catch(async (err) => {
        const probe = await collectHomeProbe(session);
        throw new Error(`${err.message} | probe=${JSON.stringify({ sendDisabled: probe.sendDisabled, sendTitle: probe.sendTitle, textareaValue: probe.textareaValue, consoleErrors: session.consoleErrors })}`);
      });

      await session.eval(`document.querySelector('button[aria-label="发送消息"]').click()`);

      const afterFirstTurn = await waitUntil(async () => {
        const p = await collectHomeProbe(session);
        if (p.synthBadges >= 1 && p.followups.length >= 1 && !p.logExcerpt.includes("灵枢推演中")) {
          if (mode === "mock") {
            return p.hasSteadyPhrase && p.followups.length === 3 ? p : null;
          }
          return p.logLen > 40 ? p : null;
        }
        return null;
      }, timeoutMs, "first turn synthesis + followups + chart stage").catch(async (err) => {
        const p = await collectHomeProbe(session);
        throw new Error(`${err.message} | probe=${JSON.stringify({ synthBadges: p.synthBadges, followups: p.followups, hasSteadyPhrase: p.hasSteadyPhrase, logLen: p.logLen, logExcerpt: p.logExcerpt, logTail: p.logTail, alerts: p.alerts, consoleErrors: session.consoleErrors, pageErrors: session.pageErrors })}`);
      });

      record(
        "desktop-1440x900 turn output + synthesis card + followups + zero envelope leak",
        afterFirstTurn.synthBadges >= 1 &&
          afterFirstTurn.followups.length >= 1 &&
          !afterFirstTurn.envelopeLeaked &&
          (mode !== "mock" || (afterFirstTurn.hasSteadyPhrase && afterFirstTurn.followups.length === 3)),
        `badges=${afterFirstTurn.synthBadges} followups=${afterFirstTurn.followups.length} stageTab=${afterFirstTurn.activeStageTab}`,
      );
      record(
        "desktop-1440x900 right-hand live chart stage activated",
        afterFirstTurn.hasChartFrame && afterFirstTurn.activeStageTab.includes("实时盘面"),
        `activeStageTab=${afterFirstTurn.activeStageTab} hasChartFrame=${afterFirstTurn.hasChartFrame}`,
      );

      // In mock mode, also exercise follow-up click + subject pill popover
      let afterFollowup = null;
      let subjectSwitchInfo = null;
      if (mode === "mock") {
        const prevLen = afterFirstTurn.logLen;
        await session.eval(`(() => {
          const btn = document.querySelector('[role="group"][aria-label="智能追问建议"] button');
          if (btn) btn.click();
        })()`);
        afterFollowup = await waitUntil(async () => {
          const p = await collectHomeProbe(session);
          const count = await session.eval(`document.querySelectorAll('[role="group"][aria-label="本轮实算术数徽章"]').length`);
          return count >= 2 && p.logLen > prevLen ? p : null;
        }, timeoutMs, "follow-up second turn completion");
        record(
          "desktop-1440x900 follow-up click triggers second turn",
          Boolean(afterFollowup && afterFollowup.logLen > prevLen),
          `logLen ${prevLen}->${afterFollowup.logLen}`,
        );
      }

      // Subject pill popover open & inspect (and switch if >=2 profiles available)
      await session.eval(`document.querySelector('button[aria-label="切换或编辑命主档案"]')?.click()`);
      subjectSwitchInfo = await waitUntil(async () => {
        return await session.eval(`(() => {
          const editBtn = Array.from(document.querySelectorAll('button')).find(b => b.textContent?.includes('编辑 / 新建生辰'));
          if (!editBtn) return null;
          const dialog = editBtn.closest('[role="dialog"]') || editBtn.parentElement?.parentElement;
          const profileBtns = Array.from(dialog?.querySelectorAll('button') || []).filter(b => b !== editBtn && !b.textContent?.includes('编辑'));
          return { count: profileBtns.length, names: profileBtns.map(b => b.textContent?.trim() || '') };
        })()`);
      }, timeoutMs, "subject pill popover open");
      await session.eval(`(() => {
        document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
        document.querySelector('button[aria-label="切换或编辑命主档案"]')?.click();
      })()`);
      record(
        "desktop-1440x900 subject pill popover opens cleanly",
        Boolean(subjectSwitchInfo && subjectSwitchInfo.count >= 1),
        `profiles=${subjectSwitchInfo?.count ?? 0}`,
      );

      const desktopFinal = await collectHomeProbe(session);
      const desktopShot = await session.send("Page.captureScreenshot", { format: "png" });
      writeFileSync(join(evidenceDir, `${mode}-desktop-1440x900.png`), Buffer.from(desktopShot.data, "base64"));
      writeFileSync(
        join(evidenceDir, `${mode}-desktop-1440x900.dom.json`),
        JSON.stringify(
          {
            viewport: { width: 1440, height: 900, mobile: false },
            initial: desktopInitial,
            afterFirstTurn,
            afterFollowup,
            subjectSwitchInfo,
            final: desktopFinal,
            consoleErrors: [...session.consoleErrors],
            pageErrors: [...session.pageErrors],
          },
          null,
          2,
        ) + "\n",
      );

      record(
        "desktop-1440x900 zero console/page errors",
        session.consoleErrors.length === 0 && session.pageErrors.length === 0,
        `console=${session.consoleErrors.length} page=${session.pageErrors.length}`,
      );
      record(
        "desktop-1440x900 zero forbidden copy after turns",
        desktopFinal.forbiddenHits.length === 0,
        `hits=${JSON.stringify(desktopFinal.forbiddenHits)}`,
      );

      // ── 2. Mobile 375x812 (fresh session/state check on clean page) ──────
      const mobileTargetRes = await fetch(`http://127.0.0.1:${cdpPort}/json/new?${encodeURIComponent("about:blank")}`, {
        method: "PUT",
      }).catch(async () => await fetch(`http://127.0.0.1:${cdpPort}/json/new?about:blank`));
      const mobileTarget = await mobileTargetRes.json();
      const mobileSession = new CdpSession(mobileTarget.webSocketDebuggerUrl);
      await mobileSession.connect();

      try {
        await mobileSession.send("Emulation.setDeviceMetricsOverride", {
          width: 375,
          height: 812,
          deviceScaleFactor: 2,
          mobile: true,
        });
        await mobileSession.send("Emulation.setTouchEmulationEnabled", { enabled: true, maxTouchPoints: 5 });
        if (authSession || mode === "mock") {
          await mobileSession.send("Page.addScriptToEvaluateOnNewDocument", {
            source: `try {
              ${mode === "mock" ? "window.XUANYU_API_BASE_URL = ''; window.XUANYU_CLOUD_API_BASE_URL = '';" : ""}
              ${authSession ? `localStorage.setItem('xuanyu.session', ${JSON.stringify(JSON.stringify(authSession))}); localStorage.setItem('xuanyu.ai.mode', 'server');` : ""}
            } catch {}`,
          });
        }
        mobileSession.consoleErrors.length = 0;
        mobileSession.pageErrors.length = 0;

        await mobileSession.send("Page.navigate", { url: `${webUrl.replace(/\/+$/, "")}/#home` });
        const mobileProbe = await waitUntil(async () => {
          const p = await collectHomeProbe(mobileSession);
          return p.ready === "complete" && p.hasHub && p.mobileTabs.length === 2 && p.hasTextbox ? p : null;
        }, timeoutMs, "mobile-375x812 #home");

        const oracleTabSelected = mobileProbe.mobileTabs.some((t) => t.text.includes("对话") && t.selected);
        const hasStageTab = mobileProbe.mobileTabs.some((t) => t.text.includes("实盘"));
        record(
          "mobile-375x812 shows 对话 | 实盘 toggle defaulting to 对话",
          oracleTabSelected && hasStageTab,
          `tabs=${JSON.stringify(mobileProbe.mobileTabs)}`,
        );
        record(
          "mobile-375x812 composer accessible in viewport",
          mobileProbe.hasTextbox && mobileProbe.hasSendBtn && mobileProbe.composerInViewport,
          `composerInViewport=${mobileProbe.composerInViewport}`,
        );
        record(
          "mobile-375x812 zero horizontal overflow",
          mobileProbe.scrollWidth <= mobileProbe.innerWidth + 1,
          `scrollWidth=${mobileProbe.scrollWidth} innerWidth=${mobileProbe.innerWidth}`,
        );
        record(
          "mobile-375x812 touch targets >= 44px",
          mobileProbe.touchViolations.length === 0,
          `violations=${JSON.stringify(mobileProbe.touchViolations)}`,
        );

        // Toggle to 实盘 and back to 对话
        await mobileSession.eval(`(() => {
          const tabs = Array.from(document.querySelectorAll('[role="tablist"][aria-label="对话与实盘切换"] [role="tab"]'));
          const stageBtn = tabs.find(t => t.textContent?.includes('实盘'));
          if (stageBtn) stageBtn.click();
        })()`);
        const mobileSwitched = await waitUntil(async () => {
          const p = await collectHomeProbe(mobileSession);
          return p.mobileTabs.some((t) => t.text.includes("实盘") && t.selected) ? p : null;
        }, timeoutMs, "mobile switch to 实盘");
        record(
          "mobile-375x812 switches cleanly to 实盘 pane",
          mobileSwitched.mobileTabs.some((t) => t.text.includes("实盘") && t.selected),
        );
        await mobileSession.eval(`(() => {
          const tabs = Array.from(document.querySelectorAll('[role="tablist"][aria-label="对话与实盘切换"] [role="tab"]'));
          const oracleBtn = tabs.find(t => t.textContent?.includes('对话'));
          if (oracleBtn) oracleBtn.click();
        })()`);
        await sleep(300);

        const mobileShot = await mobileSession.send("Page.captureScreenshot", { format: "png" });
        writeFileSync(join(evidenceDir, `${mode}-mobile-375x812.png`), Buffer.from(mobileShot.data, "base64"));
        writeFileSync(
          join(evidenceDir, `${mode}-mobile-375x812.dom.json`),
          JSON.stringify(
            {
              viewport: { width: 375, height: 812, mobile: true },
              probe: mobileProbe,
              switchedToStage: mobileSwitched,
              consoleErrors: [...mobileSession.consoleErrors],
              pageErrors: [...mobileSession.pageErrors],
            },
            null,
            2,
          ) + "\n",
        );

        record(
          "mobile-375x812 zero console/page errors",
          mobileSession.consoleErrors.length === 0 && mobileSession.pageErrors.length === 0,
          `console=${mobileSession.consoleErrors.length} page=${mobileSession.pageErrors.length}`,
        );
        record(
          "mobile-375x812 zero forbidden internal copy",
          mobileProbe.forbiddenHits.length === 0,
          `hits=${JSON.stringify(mobileProbe.forbiddenHits)}`,
        );
      } finally {
        await mobileSession.close();
      }
    } finally {
      await session.close();
    }
  } finally {
    await stopOwnedChild(child);
    try {
      rmSync(userDataDir, { recursive: true, force: true });
    } catch {
      /* best effort cleanup */
    }
  }

  return { browserExe, checks };
}

async function runMockMode(flags, evidenceDir) {
  const tmpRoot = mkdtempSync(join(tmpdir(), "xuanyu-agent-smoke-"));
  let mockOpenAI = null;
  let proxyServer = null;
  let cloudChild = null;
  let builtBinary = false;
  let cloudPort = null;

  try {
    if (flags.build === "force" || (flags.build === "auto" && distNeedsBuild(ROOT))) {
      console.log("== build xuanyu-cloud binary (Go)");
      buildCloudGo(ROOT);
      builtBinary = true;
    }
    const cloudBin = join(ROOT, BINARY_RELATIVE_PATH);
    assert(existsSync(cloudBin), `缺少 xuanyu-cloud 二进制: ${cloudBin}`);

    mockOpenAI = await startMockOpenAIServer();
    cloudPort = await pickSafePort();
    assert(!RESERVED_PORTS.includes(cloudPort) && (await portIsFree(cloudPort)), `端口不可用: ${cloudPort}`);

    const apiBaseUrl = `http://127.0.0.1:${cloudPort}`;
    let stderrBuf = "";
    let launchError = null;
    cloudChild = spawnOwned(
      cloudBin,
      ["--standalone", "--endpoint-file", join(tmpRoot, "xuanyu-cloud-endpoint.json")],
      {
        replaceKey: `port-${cloudPort}`,
        env: buildIsolatedCloudEnv(cloudPort, mockOpenAI.baseUrl, tmpRoot),
      },
    );
    cloudChild.on("error", (err) => {
      launchError = err;
    });
    cloudChild.stdout.on("data", () => {});
    cloudChild.stderr.on("data", (c) => {
      stderrBuf = (stderrBuf + String(c)).slice(-20000);
    });

    await waitForHealth(apiBaseUrl, flags.timeoutMs, cloudChild, () => stderrBuf, () => launchError);
    console.log(`== mock stack ready: cloud=${apiBaseUrl}, mockOpenAI=${mockOpenAI.baseUrl}`);

    const backendOut = await runMockBackendChecks(apiBaseUrl, flags.timeoutMs);
    const backendResults = backendOut.results;

    let browserResult = null;
    const distDir = join(ROOT, "web", "dist");
    const shouldRunBrowser = !flags.backendOnly && (flags.withBrowser || flags.webUrl || existsSync(join(distDir, "index.html")));
    if (shouldRunBrowser) {
      let targetWebUrl = flags.webUrl;
      if (!targetWebUrl) {
        assert(existsSync(join(distDir, "index.html")), "缺少 web/dist/index.html（请先 pnpm build 或传 --backend-only）");
        proxyServer = await startStaticAndApiProxyServer(distDir, apiBaseUrl);
        targetWebUrl = proxyServer.baseUrl;
      }
      browserResult = await runBrowserChecks({
        webUrl: targetWebUrl,
        evidenceDir,
        timeoutMs: flags.timeoutMs,
        mode: "mock",
        authSession: backendOut.session,
      });
    } else {
      console.log("SKIP [browser] --backend-only 或未找到 web/dist/index.html");
    }

    return { mode: "mock", backendResults, browserResult };
  } finally {
    await stopOwnedChild(cloudChild);
    if (proxyServer) await new Promise((r) => proxyServer.server.close(r));
    if (mockOpenAI) await new Promise((r) => mockOpenAI.server.close(r));
    if (builtBinary) {
      try {
        rmSync(join(ROOT, BINARY_RELATIVE_PATH), { force: true });
      } catch {
        /* ignore */
      }
    }
    try {
      rmSync(tmpRoot, { recursive: true, force: true });
    } catch {
      /* ignore */
    }
  }
}

async function runLiveMode(flags, evidenceDir) {
  const webUrl = flags.webUrl || "http://127.0.0.1:5173";
  const apiBaseUrl = flags.apiUrl || "http://127.0.0.1:8091";

  const healthResp = await fetch(`${apiBaseUrl}/api/v1/health`, { signal: AbortSignal.timeout(flags.timeoutMs) });
  assert(healthResp.ok, `live 后端不健康: ${apiBaseUrl}/api/v1/health -> ${healthResp.status}`);
  console.log(`PASS [live] health ${apiBaseUrl}/api/v1/health -> ${healthResp.status}`);

  const planResp = await fetch(`${apiBaseUrl}/api/v2/ai/agent/plan`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ query: "我今年下半年事业和感情会有转机吗？", hasSelfProfile: true }),
    signal: AbortSignal.timeout(flags.timeoutMs),
  });
  const planBody = await planResp.json();
  assert(planResp.status === 200 && planBody.intent === "annual_luck", `live /plan 检查失败: ${planResp.status} ${JSON.stringify(planBody)}`);
  console.log(`PASS [live] POST /api/v2/ai/agent/plan -> intent=${planBody.intent}`);

  const browserResult = flags.backendOnly
    ? null
    : await runBrowserChecks({
        webUrl,
        evidenceDir,
        timeoutMs: flags.timeoutMs,
        mode: "live",
      });

  return { mode: "live", webUrl, apiBaseUrl, browserResult };
}

function printHelp() {
  console.log("用法: node scripts/e2e/agent-hub-smoke.mjs [--mode=mock|--mode=live] [--backend-only|--with-browser] [--web-url=URL] [--api-url=URL] [--evidence-dir=DIR] [--timeout=MS] [--build|--no-build]");
}

async function main(argv) {
  const flags = parseFlags(argv);
  if (flags.help) {
    printHelp();
    return 0;
  }

  const evidenceDir = flags.evidenceDir
    ? resolve(flags.evidenceDir)
    : mkdtempSync(join(tmpdir(), "xuanyu-agent-hub-evidence-"));
  mkdirSync(evidenceDir, { recursive: true });

  const dataBefore = snapshotDataDir(ROOT);
  let result;
  let runError = null;
  try {
    result = flags.mode === "live"
      ? await runLiveMode(flags, evidenceDir)
      : await runMockMode(flags, evidenceDir);
  } catch (err) {
    runError = err;
  }
  const dataAfter = snapshotDataDir(ROOT);
  const dataDiffs = diffDataSnapshots(dataBefore, dataAfter).filter((d) => {
    // Live dev server (port 8091) may refresh its endpoint heartbeat file independently during mock runs.
    if (flags.mode === "mock" && d.includes("runtime/endpoints/xuanyu-cloud.json")) return false;
    return true;
  });
  if (runError) {
    if (dataDiffs.length > 0) {
      console.error(`WARN: .data/ diffs also observed: ${dataDiffs.join("; ")}`);
    }
    throw runError;
  }
  if (dataDiffs.length > 0) {
    throw new Error(`.data/ 目录在测试期间发生非预期变更:\n${dataDiffs.join("\n")}`);
  }
  console.log("PASS [safety] .data/ snapshot unchanged");

  writeFileSync(join(evidenceDir, `${flags.mode}-summary.json`), JSON.stringify(result, null, 2) + "\n");
  console.log(`agent-hub smoke (${flags.mode}): OK (evidence: ${evidenceDir})`);
  return 0;
}

const isDirect = process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href;
if (isDirect) {
  main(process.argv.slice(2)).then(
    (code) => {
      process.exitCode = code;
    },
    (error) => {
      console.error(`FAIL ${error?.stack || error}`);
      process.exitCode = 1;
    },
  );
}
