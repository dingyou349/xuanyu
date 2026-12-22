#!/usr/bin/env node
/**
 * Local AI dev stack bootstrap, non-secret diagnostic checker, and unified single-backend launcher.
 *
 * Unified single-backend topology: `xuanyu` web (5173) -> `xuanyu-cloud` (`backend/cloud-go`,
 * port 8091/18090 with local `/api/v1/model-transport` + internal channel 18096) + PostgreSQL,
 * eliminating separate gateway (8092) and Rust (8090) processes during daily web development.
 *
 * Security rule: NEVER print passwords, JWT secrets, HMAC secrets, API keys, or keyring bytes.
 */
import { randomBytes, randomUUID } from "node:crypto";
import { chmodSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import http from "node:http";
import net from "node:net";
import { userInfo } from "node:os";
import { spawn, spawnSync } from "node:child_process";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import {
  discoverHealthyEndpoint,
  endpointFilePath,
  findAvailablePort,
  parseFallbackRangeEnv,
  parseToggleEnv,
  removeEndpointIfOwned,
  resolveOrAllocateEndpoint,
  writeEndpointAtomic,
} from "./lib/runtime-endpoints.mjs";

const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const ADMIN_ROOT = resolve(REPO_ROOT, "..", "xuanyu-admin");
const RUNTIME_DIR = resolve(REPO_ROOT, ".runtime");
const STACK_ENV_PATH = resolve(RUNTIME_DIR, "local-dev-stack.env");
const KEYRING_PATH = resolve(RUNTIME_DIR, "local-dev-keyring.json");
const LOCAL_OVERRIDE_ENV_PATH = resolve(REPO_ROOT, ".env.local");
const WEB_DEV_LOCAL_ENV_PATH = resolve(REPO_ROOT, "web", ".env.development.local");
const MAILPIT_COMPOSE_PATH = resolve(REPO_ROOT, "deploy", "mailpit", "compose.yml");
const AUTH_MIGRATIONS = [
  "auth/001_oauth.sql",
  "auth/002_email_verification.sql",
  "auth/003_google_oauth.sql",
  "auth/004_account_avatars.sql",
  "auth/005_discord_oauth.sql",
  "auth/006_qq_oauth.sql",
  "auth/007_linuxdo_oauth.sql",
  "auth/008_account_merge.sql",
  "auth/009_email_account_security.sql",
  "auth/010_usernames.sql",
  "auth/011_session_devices.sql",
];

const REQUIRED_KEYS = [
  "XUANYU_AI_DATABASE_URL",
  "XUANYU_AI_DATABASE_USER",
  "XUANYU_AI_DATABASE_PASSWORD",
  "XUANYU_AI_PROVIDER_KEYRING_FILE",
  "XUANYU_AI_INTERNAL_PORT",
  "XUANYU_AI_INTERNAL_ORIGIN",
  "XUANYU_AI_INTERNAL_SECRET",
  "XUANYU_AI_POLICY_HMAC_SECRET",
  "XUANYU_AI_COMMERCE_HMAC_SECRET",
  "XUANYU_JWT_SECRET",
  "XUANYU_CORS_ALLOWED_ORIGINS",
  "XUANYU_ADMIN_ORIGINS",
  "XUANYU_AI_ALLOW_INITIAL_PROVIDER",
];

function parseEnvFile(filePath) {
  const out = Object.create(null);
  if (!existsSync(filePath)) return out;
  const content = readFileSync(filePath, "utf8").replace(/^\uFEFF/, "");
  for (const rawLine of content.split(/\r?\n/)) {
    const trimmed = rawLine.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const withoutExport = trimmed.startsWith("export ") ? trimmed.slice(7).trim() : trimmed;
    const eq = withoutExport.indexOf("=");
    if (eq <= 0) continue;
    const key = withoutExport.slice(0, eq).trim();
    if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(key)) continue;
    let value = withoutExport.slice(eq + 1).trim();
    if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
      value = value.slice(1, -1);
    }
    out[key] = value;
  }
  return out;
}

function validateKeyringFile(filePath) {
  if (!filePath || !existsSync(filePath)) return { ok: false, reason: "missing" };
  try {
    const data = JSON.parse(readFileSync(filePath, "utf8"));
    if (!data || typeof data !== "object" || data.version !== 1) return { ok: false, reason: "invalid-version" };
    const enc = data.encryptionKeys?.[data.currentEncryptionKeyId];
    const cmd = data.commandKeys?.[data.currentCommandKeyId];
    if (typeof enc !== "string" || typeof cmd !== "string") return { ok: false, reason: "missing-active-key" };
    if (Buffer.from(enc, "base64url").length !== 32 || Buffer.from(cmd, "base64url").length !== 32) {
      return { ok: false, reason: "invalid-key-length" };
    }
    return { ok: true, encKeyId: data.currentEncryptionKeyId, cmdKeyId: data.currentCommandKeyId };
  } catch {
    return { ok: false, reason: "unreadable-json" };
  }
}

function restrictSecretFilePermissions(filePath) {
  if (!filePath || !existsSync(filePath)) return;
  if (process.platform !== "win32") {
    try { chmodSync(filePath, 0o600); } catch { /* ignore */ }
    return;
  }
  try {
    const username = userInfo().username;
    if (!username) return;
    const domain = process.env.USERDOMAIN?.trim();
    const account = domain ? `${domain}\\${username}` : username;
    spawnSync(
      "icacls",
      [
        filePath,
        "/inheritance:r",
        "/grant:r",
        `${account}:(F)`,
        "*S-1-5-18:(F)",
        "*S-1-5-32-544:(F)",
      ],
      { stdio: "ignore" },
    );
  } catch {
    // Best-effort Windows ACL tightening.
  }
}

function ensureKeyring() {
  mkdirSync(RUNTIME_DIR, { recursive: true });
  if (existsSync(KEYRING_PATH)) {
    const status = validateKeyringFile(KEYRING_PATH);
    if (!status.ok) {
      throw new Error(
        `Existing local keyring at ${KEYRING_PATH} is invalid (${status.reason}). Refusing to overwrite it automatically.`,
      );
    }
    restrictSecretFilePermissions(KEYRING_PATH);
    return { created: false, path: KEYRING_PATH, ...status };
  }
  const encKey = randomBytes(32).toString("base64url");
  const cmdKey = randomBytes(32).toString("base64url");
  const payload = {
    version: 1,
    currentEncryptionKeyId: "enc-local-dev-1",
    encryptionKeys: { "enc-local-dev-1": encKey },
    currentCommandKeyId: "cmd-local-dev-1",
    commandKeys: { "cmd-local-dev-1": cmdKey },
  };
  writeFileSync(KEYRING_PATH, `${JSON.stringify(payload, null, 2)}\n`, { encoding: "utf8", mode: 0o600 });
  restrictSecretFilePermissions(KEYRING_PATH);
  return { created: true, path: KEYRING_PATH, encKeyId: "enc-local-dev-1", cmdKeyId: "cmd-local-dev-1" };
}

function readLocalPgSource(sourceName) {
  if (sourceName === "admin") {
    const pgEnvPath = resolve(ADMIN_ROOT, ".runtime", "local-admin-postgres.env");
    if (!existsSync(pgEnvPath)) {
      throw new Error(
        `Missing ${pgEnvPath}. Verify xuanyu-admin exists alongside xuanyu, or pass --pg-source xuanyu.`,
      );
    }
    const env = parseEnvFile(pgEnvPath);
    const user = env.POSTGRES_USER?.trim();
    const db = env.POSTGRES_DB?.trim();
    const password = env.POSTGRES_PASSWORD ?? "";
    if (!user || !db || !password) {
      throw new Error(`Incomplete PostgreSQL credentials in ${pgEnvPath}.`);
    }
    return {
      source: "xuanyu-admin (127.0.0.1:55434)",
      url: `postgresql://127.0.0.1:55434/${encodeURIComponent(db)}`,
      user,
      password,
    };
  }
  if (sourceName === "xuanyu") {
    const pgEnvPath = resolve(RUNTIME_DIR, "ai-postgres.env");
    if (!existsSync(pgEnvPath)) {
      throw new Error(`Missing ${pgEnvPath}. Run scripts/start-ai-postgres.ps1 first or use --pg-source admin.`);
    }
    const env = parseEnvFile(pgEnvPath);
    const port = env.XUANYU_AI_PG_PORT?.trim() || "55432";
    const password = env.XUANYU_AI_PG_PASSWORD ?? "";
    if (!password) {
      throw new Error(`Missing XUANYU_AI_PG_PASSWORD in ${pgEnvPath}.`);
    }
    return {
      source: `xuanyu (127.0.0.1:${port})`,
      url: `postgresql://127.0.0.1:${port}/xuanyu_ai`,
      user: "xuanyu_ai",
      password,
    };
  }
  throw new Error(`Unsupported --pg-source "${sourceName}". Expected "admin" or "xuanyu".`);
}

function randomSecretHex() {
  return randomBytes(32).toString("hex");
}

function runInit(args) {
  let pgSource = "admin";
  let allowFakeIpFlag;
  for (let i = 0; i < args.length; i += 1) {
    const arg = args[i];
    if (arg === "--pg-source") {
      pgSource = args[++i] ?? "";
    } else if (arg === "--allow-fake-ip") {
      allowFakeIpFlag = true;
    } else if (arg === "--no-fake-ip") {
      allowFakeIpFlag = false;
    } else {
      throw new Error(`Unknown init argument: ${arg}`);
    }
  }

  const keyring = ensureKeyring();
  const pg = readLocalPgSource(pgSource);
  const existing = parseEnvFile(STACK_ENV_PATH);
  const hadExisting = existsSync(STACK_ENV_PATH);

  const values = {
    XUANYU_AI_DATABASE_URL: pg.url,
    XUANYU_AI_DATABASE_USER: pg.user,
    XUANYU_AI_DATABASE_PASSWORD: pg.password,
    XUANYU_AI_PROVIDER_KEYRING_FILE: keyring.path.replaceAll("\\", "/"),
    XUANYU_AI_INTERNAL_PORT: existing.XUANYU_AI_INTERNAL_PORT || "18096",
    XUANYU_AI_INTERNAL_ORIGIN: existing.XUANYU_AI_INTERNAL_ORIGIN || "http://127.0.0.1:18096",
    XUANYU_AI_INTERNAL_SECRET: existing.XUANYU_AI_INTERNAL_SECRET || randomSecretHex(),
    XUANYU_AI_POLICY_HMAC_SECRET: existing.XUANYU_AI_POLICY_HMAC_SECRET || randomSecretHex(),
    XUANYU_AI_COMMERCE_HMAC_SECRET: existing.XUANYU_AI_COMMERCE_HMAC_SECRET || randomSecretHex(),
    XUANYU_JWT_SECRET: existing.XUANYU_JWT_SECRET || randomSecretHex(),
    XUANYU_CORS_ALLOWED_ORIGINS: existing.XUANYU_CORS_ALLOWED_ORIGINS || "http://127.0.0.1:5173,http://localhost:5173",
    XUANYU_ADMIN_ORIGINS: existing.XUANYU_ADMIN_ORIGINS || "http://127.0.0.1:5199,http://localhost:5199",
    XUANYU_AI_ALLOW_INITIAL_PROVIDER: existing.XUANYU_AI_ALLOW_INITIAL_PROVIDER || "1",
  };

  const allowFakeIp = allowFakeIpFlag !== undefined
    ? (allowFakeIpFlag ? "1" : "0")
    : existing.XUANYU_AI_DEV_ALLOW_FAKE_IP;
  const allowedHttpBase = existing.XUANYU_AI_ALLOWED_HTTP_BASE_URL;

  const emailProvider = existing.XUANYU_EMAIL_PROVIDER || "smtp";
  const emailEnabled = existing.XUANYU_EMAIL_OTP_ENABLED || "1";
  const emailSender = existing.XUANYU_EMAIL_SENDER || "no-reply@xuanyu.local";
  const emailSenderName = existing.XUANYU_EMAIL_SENDER_NAME || "玄语";
  const emailOtpSecret = existing.XUANYU_EMAIL_OTP_SECRET || randomSecretHex();
  const emailSmtpHost = existing.XUANYU_EMAIL_SMTP_HOST || "127.0.0.1";
  const emailSmtpPort = existing.XUANYU_EMAIL_SMTP_PORT || "1025";
  const emailSmtpSecure = existing.XUANYU_EMAIL_SMTP_SECURE || "false";

  const trialEnabled = existing.XUANYU_AI_TRIAL_ENABLED || "1";
  const trialRequireTurnstile = existing.XUANYU_AI_TRIAL_REQUIRE_TURNSTILE || "0";
  const trialDailyLimit = existing.XUANYU_TRIAL_DAILY_LIMIT || "50";
  const trialGlobalLimit = existing.XUANYU_TRIAL_GLOBAL_LIMIT || "5000";
  const trialHmacSecret = existing.XUANYU_TRIAL_HMAC_SECRET || randomSecretHex();

  const lines = [
    "# Auto-generated by `pnpm ai:dev:init` for local development ONLY (never commit).",
    "# Loaded automatically in non-production by xuanyu-cloud and xuanyu-admin backend.",
    `XUANYU_AI_DATABASE_URL=${values.XUANYU_AI_DATABASE_URL}`,
    `XUANYU_AI_DATABASE_USER=${values.XUANYU_AI_DATABASE_USER}`,
    `XUANYU_AI_DATABASE_PASSWORD=${values.XUANYU_AI_DATABASE_PASSWORD}`,
    `XUANYU_AI_PROVIDER_KEYRING_FILE=${values.XUANYU_AI_PROVIDER_KEYRING_FILE}`,
    `XUANYU_AI_INTERNAL_PORT=${values.XUANYU_AI_INTERNAL_PORT}`,
    `XUANYU_AI_INTERNAL_ORIGIN=${values.XUANYU_AI_INTERNAL_ORIGIN}`,
    `XUANYU_AI_INTERNAL_SECRET=${values.XUANYU_AI_INTERNAL_SECRET}`,
    `XUANYU_AI_POLICY_HMAC_SECRET=${values.XUANYU_AI_POLICY_HMAC_SECRET}`,
    `XUANYU_AI_COMMERCE_HMAC_SECRET=${values.XUANYU_AI_COMMERCE_HMAC_SECRET}`,
    `XUANYU_JWT_SECRET=${values.XUANYU_JWT_SECRET}`,
    `XUANYU_CORS_ALLOWED_ORIGINS=${values.XUANYU_CORS_ALLOWED_ORIGINS}`,
    `XUANYU_ADMIN_ORIGINS=${values.XUANYU_ADMIN_ORIGINS}`,
    `XUANYU_AI_ALLOW_INITIAL_PROVIDER=${values.XUANYU_AI_ALLOW_INITIAL_PROVIDER}`,
    `XUANYU_AI_TRIAL_ENABLED=${trialEnabled}`,
    `XUANYU_AI_TRIAL_REQUIRE_TURNSTILE=${trialRequireTurnstile}`,
    `XUANYU_TRIAL_DAILY_LIMIT=${trialDailyLimit}`,
    `XUANYU_TRIAL_GLOBAL_LIMIT=${trialGlobalLimit}`,
    `XUANYU_TRIAL_HMAC_SECRET=${trialHmacSecret}`,
    `XUANYU_EMAIL_OTP_ENABLED=${emailEnabled}`,
    `XUANYU_EMAIL_PROVIDER=${emailProvider}`,
    `XUANYU_EMAIL_SENDER=${emailSender}`,
    `XUANYU_EMAIL_SENDER_NAME=${emailSenderName}`,
    `XUANYU_EMAIL_OTP_SECRET=${emailOtpSecret}`,
  ];
  if (emailProvider === "smtp" || existing.XUANYU_EMAIL_SMTP_HOST) {
    lines.push(`XUANYU_EMAIL_SMTP_HOST=${emailSmtpHost}`);
    lines.push(`XUANYU_EMAIL_SMTP_PORT=${emailSmtpPort}`);
    lines.push(`XUANYU_EMAIL_SMTP_SECURE=${emailSmtpSecure}`);
    if (existing.XUANYU_EMAIL_SMTP_USER) lines.push(`XUANYU_EMAIL_SMTP_USER=${existing.XUANYU_EMAIL_SMTP_USER}`);
    if (existing.XUANYU_EMAIL_SMTP_PASS) lines.push(`XUANYU_EMAIL_SMTP_PASS=${existing.XUANYU_EMAIL_SMTP_PASS}`);
  }
  for (const extraKey of [
    "XUANYU_EMAIL_FALLBACK_PROVIDER",
    "XUANYU_EMAIL_DAILY_LIMIT",
    "XUANYU_EMAIL_RESEND_TOKEN",
    "XUANYU_EMAIL_BREVO_API_KEY",
    "XUANYU_EMAIL_CLOUDFLARE_ACCOUNT_ID",
    "XUANYU_EMAIL_CLOUDFLARE_TOKEN",
    "XUANYU_16688_GATEWAY_URL",
    "XUANYU_16688_APP_ID",
    "XUANYU_16688_APP_SECRET",
  ]) {
    if (existing[extraKey]) lines.push(`${extraKey}=${existing[extraKey]}`);
  }
  if (allowFakeIp !== undefined) {
    lines.push(`XUANYU_AI_DEV_ALLOW_FAKE_IP=${allowFakeIp}`);
  } else {
    lines.push("# XUANYU_AI_DEV_ALLOW_FAKE_IP=1");
  }
  if (allowedHttpBase) {
    lines.push(`XUANYU_AI_ALLOWED_HTTP_BASE_URL=${allowedHttpBase}`);
  } else {
    lines.push("# XUANYU_AI_ALLOWED_HTTP_BASE_URL=http://127.0.0.1:11434/v1");
  }
  lines.push("");

  writeFileSync(STACK_ENV_PATH, lines.join("\n"), { encoding: "utf8", mode: 0o600 });
  restrictSecretFilePermissions(STACK_ENV_PATH);
  restrictSecretFilePermissions(LOCAL_OVERRIDE_ENV_PATH);

  console.log("[ai:dev:init] Local AI dev stack environment is ready.");
  console.log(`  - Stack env : ${STACK_ENV_PATH} (${hadExisting ? "updated, existing secrets preserved" : "created"})`);
  console.log(`  - Keyring   : ${keyring.path} (${keyring.created ? "created" : "preserved"}, enc=${keyring.encKeyId})`);
  console.log(`  - PG target : ${pg.source} -> ${pg.url}`);
  console.log(`  - Email OTP : enabled=${emailEnabled}, provider=${emailProvider}${emailProvider === "smtp" ? ` (${emailSmtpHost}:${emailSmtpPort})` : ""}, sender=${emailSender}`);
  console.log("  - Secrets   : written locally only (never printed to stdout)");
  if (allowFakeIp === "1") {
    console.log("  - Fake-IP   : XUANYU_AI_DEV_ALLOW_FAKE_IP=1 enabled (dev HTTPS only)");
  }
}

function probeTcp(host, port, timeoutMs = 1000) {
  return new Promise((resolvePromise) => {
    const socket = net.createConnection({ host, port });
    let settled = false;
    const done = (ok) => {
      if (settled) return;
      settled = true;
      socket.destroy();
      resolvePromise(ok);
    };
    socket.setTimeout(timeoutMs, () => done(false));
    socket.once("connect", () => done(true));
    socket.once("error", () => done(false));
  });
}

function probeHttp(urlString, timeoutMs = 3000) {
  return new Promise((resolvePromise) => {
    let url;
    try { url = new URL(urlString); } catch { resolvePromise({ ok: false, status: 0 }); return; }
    const req = http.request(
      { hostname: url.hostname, port: url.port || 80, path: `${url.pathname}${url.search}`, method: "GET" },
      (res) => {
        let body = "";
        res.setEncoding("utf8");
        res.on("data", (chunk) => { if (body.length < 512) body += chunk; });
        res.on("end", () => resolvePromise({ ok: (res.statusCode ?? 0) >= 200 && (res.statusCode ?? 0) < 400, status: res.statusCode ?? 0, body }));
      },
    );
    req.setTimeout(timeoutMs, () => { req.destroy(); resolvePromise({ ok: false, status: 0 }); });
    req.on("error", () => resolvePromise({ ok: false, status: 0 }));
    req.end();
  });
}

async function runCheck() {
  const stackEnv = parseEnvFile(STACK_ENV_PATH);
  const overrideEnv = parseEnvFile(LOCAL_OVERRIDE_ENV_PATH);
  const merged = { ...stackEnv, ...overrideEnv };

  console.log("[ai:dev:check] Local AI dev stack diagnostics (secret values redacted)");
  console.log(`  - Stack env file : ${existsSync(STACK_ENV_PATH) ? "PRESENT" : "MISSING"} (${STACK_ENV_PATH})`);
  console.log(`  - Override file  : ${existsSync(LOCAL_OVERRIDE_ENV_PATH) ? `PRESENT (${Object.keys(overrideEnv).length} keys)` : "not set"} (${LOCAL_OVERRIDE_ENV_PATH})`);

  const missingKeys = REQUIRED_KEYS.filter((key) => !merged[key]);
  if (missingKeys.length > 0) {
    console.log(`  - Required keys  : MISSING [${missingKeys.join(", ")}] -> run \`pnpm ai:dev:init\``);
  } else {
    console.log(`  - Required keys  : OK (${REQUIRED_KEYS.length}/${REQUIRED_KEYS.length} set)`);
  }

  const keyringCheck = validateKeyringFile(merged.XUANYU_AI_PROVIDER_KEYRING_FILE);
  console.log(`  - Keyring file   : ${keyringCheck.ok ? `OK (enc=${keyringCheck.encKeyId}, cmd=${keyringCheck.cmdKeyId})` : `INVALID (${keyringCheck.reason})`}`);
  console.log(`  - Fake-IP dev    : ${merged.XUANYU_AI_DEV_ALLOW_FAKE_IP === "1" ? "ENABLED (dev HTTPS 198.18.0.0/15)" : "disabled (strict public DNS)"}`);
  console.log(`  - Allowed HTTP   : ${merged.XUANYU_AI_ALLOWED_HTTP_BASE_URL ? "CONFIGURED" : "not set"}`);
  console.log(
    `  - Email delivery : ${merged.XUANYU_EMAIL_OTP_ENABLED === "1" ? `ENABLED (primary=${merged.XUANYU_EMAIL_PROVIDER || "cloudflare"}${merged.XUANYU_EMAIL_FALLBACK_PROVIDER ? `, fallback=${merged.XUANYU_EMAIL_FALLBACK_PROVIDER}` : ""}, sender=${merged.XUANYU_EMAIL_SENDER || "missing"})` : "disabled"}`,
  );

  const webDevLocal = parseEnvFile(WEB_DEV_LOCAL_ENV_PATH);
  const webAccountTarget = webDevLocal.XUANYU_ACCOUNT_API_TARGET?.trim();
  if (webAccountTarget && !/^http:\/\/(?:127\.0\.0\.1|localhost)(?::\d+)?(?:\/|$)/i.test(webAccountTarget)) {
    let hostLabel = "<configured>";
    try { hostLabel = new URL(webAccountTarget).origin; } catch { /* ignore */ }
    console.log(`  - Web dev target : WARN web/.env.development.local sets XUANYU_ACCOUNT_API_TARGET=${hostLabel}`);
    console.log("                     -> Start unified local Web via `pnpm dev:unified` or `pnpm dev:ai-local` (sets XUANYU_LOCAL_CLOUD_DEV=1) to route directly to xuanyu-cloud 127.0.0.1:8091!");
  } else {
    console.log("  - Web dev target : OK (routes directly to single backend xuanyu-cloud 127.0.0.1:8091)");
  }

  let pgPort = 55434;
  if (merged.XUANYU_AI_DATABASE_URL) {
    try {
      const parsed = new URL(merged.XUANYU_AI_DATABASE_URL);
      if (parsed.port) pgPort = Number(parsed.port);
    } catch { /* ignore */ }
  }
  const internalPort = Number(merged.XUANYU_AI_INTERNAL_PORT || "18096");

  const [pgUp, cloudHealth, discoveredGo, internalUp, adminHealth, gatewayHealth, discoveredGateway, adminWeb, mainWeb, aiMode, emailStatus, oauthProviders, modelTransport, mailpitSmtp, mailpitUi] = await Promise.all([
    probeTcp("127.0.0.1", pgPort),
    probeHttp("http://127.0.0.1:8091/api/v1/health"),
    discoverHealthyEndpoint(REPO_ROOT, "xuanyu-cloud", "http://127.0.0.1:18090"),
    probeTcp("127.0.0.1", internalPort),
    probeHttp("http://127.0.0.1:8093/healthz"),
    probeHttp("http://127.0.0.1:8092/health/live"),
    discoverHealthyEndpoint(REPO_ROOT, "gateway", "http://127.0.0.1:8092"),
    probeHttp("http://127.0.0.1:5199/"),
    probeHttp("http://127.0.0.1:5173/"),
    probeHttp("http://127.0.0.1:8091/api/v2/ai/mode"),
    probeHttp("http://127.0.0.1:8091/api/v1/auth/email/status"),
    probeHttp("http://127.0.0.1:8091/api/v1/auth/oauth/providers"),
    probeHttp("http://127.0.0.1:8091/api/v1/model-transport"),
    probeTcp("127.0.0.1", 1025),
    probeHttp("http://127.0.0.1:8025/"),
  ]);

  console.log("");
  console.log("  Service probes:");
  console.log(`  - PostgreSQL    (127.0.0.1:${pgPort}) : ${pgUp ? "UP" : "DOWN"}`);
  const goDrift = discoveredGo?.drifted ? ` (drifted -> ${discoveredGo.origin})` : "";
  console.log(`  - xuanyu-cloud  (127.0.0.1:18090/8091) : ${cloudHealth.ok ? `UP (${cloudHealth.status})` : discoveredGo ? `UP${goDrift}` : "DOWN"} [unified Go backend]`);
  console.log(`  - internal ch   (127.0.0.1:${internalPort}) : ${internalUp ? "UP" : "DOWN"}`);
  console.log(`  - xuanyu web    (127.0.0.1:5173)  : ${mainWeb.ok ? `UP (${mainWeb.status})` : "DOWN"}`);
  console.log(`  - admin-backend (127.0.0.1:8093)  : ${adminHealth.ok ? `UP (${adminHealth.status})` : "DOWN"} (optional)`);
  console.log(`  - admin console (127.0.0.1:5199)  : ${adminWeb.ok ? `UP (${adminWeb.status})` : "DOWN"} (optional)`);
  const gwDrift = discoveredGateway?.drifted ? ` (drifted -> ${discoveredGateway.origin})` : "";
  console.log(`  - gateway       (127.0.0.1:8092)  : ${gatewayHealth.ok ? `UP (${gatewayHealth.status})` : discoveredGateway ? `UP${gwDrift}` : "DOWN"} (legacy optional)`);
  console.log(`  - Mailpit SMTP  (127.0.0.1:1025)  : ${mailpitSmtp ? "UP" : "DOWN"}`);
  console.log(`  - Mailpit UI    (127.0.0.1:8025)  : ${mailpitUi.ok ? `UP (${mailpitUi.status})` : "DOWN"}`);
  const liveCloudOrigin = cloudHealth.ok ? "http://127.0.0.1:8091" : discoveredGo?.origin;
  if (liveCloudOrigin) {
    const [m, t, e, o] = cloudHealth.ok
      ? [aiMode, modelTransport, emailStatus, oauthProviders]
      : await Promise.all([
          probeHttp(`${liveCloudOrigin}/api/v2/ai/mode`),
          probeHttp(`${liveCloudOrigin}/api/v1/model-transport`),
          probeHttp(`${liveCloudOrigin}/api/v1/auth/email/status`),
          probeHttp(`${liveCloudOrigin}/api/v1/auth/oauth/providers`),
        ]);
    console.log(`  - /api/v2/ai/mode                 : ${m.ok ? `OK (${m.body.trim()})` : `HTTP ${m.status} ${m.body.trim()}`}`);
    console.log(`  - /api/v1/model-transport         : ${t.ok ? `OK (${t.body.trim()})` : `HTTP ${t.status} ${t.body.trim()}`}`);
    console.log(`  - /api/v1/auth/email/status       : ${e.ok ? `OK (${e.body.trim()})` : `HTTP ${e.status} ${e.body.trim()}`}`);
    console.log(`  - /api/v1/auth/oauth/providers    : ${o.ok ? `OK (${o.body.trim()})` : `HTTP ${o.status} ${o.body.trim()}`}`);
  }
}

async function resolveCloudPortsAndSpawn() {
  const stackEnv = parseEnvFile(STACK_ENV_PATH);
  const preferredCloudPort = Number(process.env.XUANYU_PORT || process.env.PORT || "8091");
  const preferredInternalPort = Number(process.env.XUANYU_AI_INTERNAL_PORT || stackEnv.XUANYU_AI_INTERNAL_PORT || "18096");
  const fallback = parseToggleEnv(process.env.XUANYU_PORT_FALLBACK, true);
  const range = parseFallbackRangeEnv(process.env.XUANYU_PORT_FALLBACK_RANGE, 20);
  const allowEphemeral = parseToggleEnv(process.env.XUANYU_PORT_FALLBACK_EPHEMERAL, true);

  const cloudPlan = await resolveOrAllocateEndpoint(REPO_ROOT, "xuanyu-cloud", preferredCloudPort, {
    replace: false,
    fallback,
    range,
    allowEphemeral,
  });
  if (cloudPlan.action === "reuse") {
    console.log(`[ai:dev:cloud] Reusing healthy xuanyu-cloud at ${cloudPlan.origin}`);
    return { reused: true, origin: cloudPlan.origin, port: cloudPlan.port, child: null, cleanup: () => {} };
  }
  const internalPort = await findAvailablePort(preferredInternalPort, {
    fallback,
    range,
    allowEphemeral,
    exclude: new Set([cloudPlan.port]),
  });
  if (cloudPlan.drifted) {
    console.warn(`[ai:dev:cloud] Preferred port ${preferredCloudPort} occupied by another app; starting xuanyu-cloud on ${cloudPlan.origin}`);
  }
  if (internalPort && internalPort !== preferredInternalPort) {
    console.warn(`[ai:dev:cloud] Internal port ${preferredInternalPort} occupied; using 127.0.0.1:${internalPort}`);
  }

  const cloudDir = resolve(REPO_ROOT, "backend", "cloud-go");
  const goExe = process.platform === "win32" ? "go.exe" : "go";
  const binaryPath = resolve(cloudDir, "dist", process.platform === "win32" ? "xuanyu-cloud.exe" : "xuanyu-cloud");
  mkdirSync(resolve(cloudDir, "dist"), { recursive: true });
  const built = spawnSync(goExe, ["-C", cloudDir, "build", "-o", binaryPath, "./cmd/xuanyu-cloud"], { cwd: REPO_ROOT, stdio: "inherit" });
  if (built.error || built.status !== 0) {
    throw new Error(`xuanyu-cloud build failed (${built.error?.message || built.status})`);
  }
  const runOwned = resolve(REPO_ROOT, "scripts", "run-owned.py");
  const pythonCmd = process.platform === "win32" ? "python.exe" : "python3";
  const child = spawn(
    pythonCmd,
    [runOwned, "--ensure", `port-${cloudPlan.port}`, "--", binaryPath],
    {
      cwd: REPO_ROOT,
      stdio: "inherit",
      env: {
        ...process.env,
        PORT: String(cloudPlan.port),
        XUANYU_PORT: String(cloudPlan.port),
        XUANYU_PORT_FALLBACK: "off",
        ...(internalPort ? { XUANYU_AI_INTERNAL_PORT: String(internalPort), XUANYU_AI_INTERNAL_ORIGIN: `http://127.0.0.1:${internalPort}` } : {}),
        XUANYU_LOCAL_MODEL_TRANSPORT: process.env.XUANYU_LOCAL_MODEL_TRANSPORT ?? "1",
        XUANYU_DEV_SANDBOX_PAY: process.env.XUANYU_DEV_SANDBOX_PAY ?? "1",
      },
    },
  );
  const instanceId = randomUUID();
  const manifestPath = endpointFilePath(REPO_ROOT, "xuanyu-cloud");
  writeEndpointAtomic(manifestPath, {
    schema: 1,
    service: "xuanyu-cloud",
    instanceId,
    pid: child.pid ?? process.pid,
    startedAt: new Date().toISOString(),
    workspace: REPO_ROOT,
    bindAddress: "127.0.0.1",
    preferredPort: preferredCloudPort,
    port: cloudPlan.port,
    origin: cloudPlan.origin,
    drifted: cloudPlan.drifted,
  });
  const cleanup = () => removeEndpointIfOwned(manifestPath, { instanceId, pid: child.pid ?? process.pid });
  child.once("exit", cleanup);
  return { reused: false, origin: cloudPlan.origin, port: cloudPlan.port, child, cleanup };
}

async function runCloud() {
  const cloud = await resolveCloudPortsAndSpawn();
  if (cloud.reused || !cloud.child) return;
  cloud.child.on("exit", (code, signal) => {
    cloud.cleanup();
    process.exitCode = code ?? (signal ? 1 : 0);
  });
}

async function spawnWebProcess(extraArgs = [], gatewayOriginOverride = null) {
  const webDir = resolve(REPO_ROOT, "web");
  const viteEntry = resolve(webDir, "node_modules", "vite", "bin", "vite.js");
  const runOwned = resolve(REPO_ROOT, "scripts", "run-owned.py");
  const pythonCmd = process.platform === "win32" ? "python.exe" : "python3";
  const preferredWebPort = Number(process.env.XUANYU_WEB_PORT || "5173");
  const webPort = await findAvailablePort(preferredWebPort, {
    fallback: parseToggleEnv(process.env.XUANYU_PORT_FALLBACK, true),
    range: parseFallbackRangeEnv(process.env.XUANYU_PORT_FALLBACK_RANGE, 20),
    allowEphemeral: parseToggleEnv(process.env.XUANYU_PORT_FALLBACK_EPHEMERAL, true),
  });
  if (webPort !== preferredWebPort) {
    console.warn(`[ai:dev:web] Preferred port ${preferredWebPort} occupied; starting Vite web on http://127.0.0.1:${webPort}/`);
  }
  const discoveredCloud = gatewayOriginOverride
    ? null
    : await discoverHealthyEndpoint(REPO_ROOT, "xuanyu-cloud", process.env.XUANYU_GATEWAY_TARGET || "http://127.0.0.1:8091");
  const gatewayTarget = gatewayOriginOverride || discoveredCloud?.origin || process.env.XUANYU_GATEWAY_TARGET || "http://127.0.0.1:8091";
  return spawn(
    pythonCmd,
    [runOwned, "--ensure", `port-${webPort}`, "--", process.execPath, viteEntry, "--host", "127.0.0.1", "--port", String(webPort), "--strictPort", ...extraArgs],
    {
      cwd: webDir,
      stdio: "inherit",
      env: {
        ...process.env,
        XUANYU_GATEWAY_TARGET: gatewayTarget,
        XUANYU_LOCAL_CLOUD_DEV: "1",
      },
    },
  );
}

async function runWeb(extraArgs) {
  const child = await spawnWebProcess(extraArgs);
  child.on("exit", (code, signal) => {
    process.exitCode = code ?? (signal ? 1 : 0);
  });
}

async function runUnifiedDev(extraArgs) {
  const cloud = await resolveCloudPortsAndSpawn();
  console.log(`[dev:unified] Using backend (${cloud.origin}) + Vite web...`);
  const web = await spawnWebProcess(extraArgs, cloud.origin);
  let shuttingDown = false;
  const stopAll = (exitCode = 0) => {
    if (shuttingDown) return;
    shuttingDown = true;
    cloud.cleanup();
    if (cloud.child && cloud.child.exitCode === null && !cloud.child.killed) cloud.child.kill();
    if (web.exitCode === null && !web.killed) web.kill();
    process.exitCode = exitCode;
  };
  process.once("SIGINT", () => stopAll(0));
  process.once("SIGTERM", () => stopAll(0));
  if (cloud.child) cloud.child.on("exit", (code) => stopAll(code ?? 0));
  web.on("exit", (code) => stopAll(code ?? 0));
}

function runMailpit(action) {
  const dockerCmd = process.platform === "win32" ? "docker.exe" : "docker";
  const composeArgs =
    process.platform === "win32"
      ? ["--context", "desktop-linux", "compose", "-f", MAILPIT_COMPOSE_PATH]
      : ["compose", "-f", MAILPIT_COMPOSE_PATH];
  const args = action === "stop" ? [...composeArgs, "down"] : [...composeArgs, "up", "-d"];
  const child = spawn(dockerCmd, args, { cwd: REPO_ROOT, stdio: "inherit" });
  child.on("exit", (code, signal) => {
    process.exitCode = code ?? (signal ? 1 : 0);
  });
}

async function runMigrateAuth() {
  const merged = { ...parseEnvFile(STACK_ENV_PATH), ...parseEnvFile(LOCAL_OVERRIDE_ENV_PATH), ...process.env };
  const url = merged.XUANYU_AI_DATABASE_URL?.trim();
  const user = merged.XUANYU_AI_DATABASE_USER?.trim();
  const password = merged.XUANYU_AI_DATABASE_PASSWORD ?? "";
  if (!url || !user || !password) throw new Error("XUANYU_AI_DATABASE_* is not configured. Run `pnpm ai:dev:init` first.");
  const parsed = new URL(url);
  if (!["127.0.0.1", "localhost", "::1"].includes(parsed.hostname)) {
    throw new Error(`Refusing to run dev auth migrations against non-loopback host: ${parsed.hostname}`);
  }
  const database = decodeURIComponent(parsed.pathname.replace(/^\//, ""));
  const port = parsed.port || "5432";
  const psqlCmd = process.platform === "win32" ? "psql.exe" : "psql";
  for (const rel of AUTH_MIGRATIONS) {
    const fullPath = resolve(REPO_ROOT, "backend", "cloud-go", "migrations", rel);
    const sql = readFileSync(fullPath, "utf8").split("-- Down Migration")[0];
    const result = spawnSync(psqlCmd, ["-X", "-v", "ON_ERROR_STOP=1", "-h", parsed.hostname, "-p", port, "-U", user, "-d", database], {
      input: sql,
      encoding: "utf8",
      env: { ...process.env, PGPASSWORD: password },
    });
    if (result.error || result.status !== 0) {
      throw new Error(`Failed applying ${rel}: ${result.error?.message || result.stderr || result.status}`);
    }
    console.log(`[ai:dev:migrate-auth] applied ${rel}`);
  }
}

const [command = "help", ...rest] = process.argv.slice(2);
try {
  if (command === "init") {
    runInit(rest);
  } else if (command === "check" || command === "status") {
    await runCheck();
  } else if (command === "dev") {
    await runUnifiedDev(rest);
  } else if (command === "cloud") {
    await runCloud();
  } else if (command === "web") {
    await runWeb(rest);
  } else if (command === "mailpit") {
    runMailpit("up");
  } else if (command === "mailpit-stop") {
    runMailpit("stop");
  } else if (command === "migrate-auth") {
    await runMigrateAuth();
  } else {
    console.log("Usage: node scripts/ai-dev-stack.mjs <dev|init|check|cloud|web|mailpit|mailpit-stop|migrate-auth>");
    console.log("  dev          Start unified single backend xuanyu-cloud (8091) + Vite web (5173) together");
    console.log("  init [--pg-source admin|xuanyu] [--allow-fake-ip|--no-fake-ip]");
    console.log("  check        Inspect local dev env, keyring, email delivery, web target, and service ports");
    console.log("  cloud        Start single backend xuanyu-cloud (8091 + local model-transport + internal 18096)");
    console.log("  web          Start xuanyu web dev server (5173 -> 8091) via run-owned.py");
    console.log("  mailpit      Start local Docker Mailpit (SMTP 127.0.0.1:1025, Web UI http://127.0.0.1:8025)");
    console.log("  mailpit-stop Stop local Docker Mailpit container");
    console.log("  migrate-auth Apply additive email/security auth migrations (002/008/009) to local loopback PG");
  }
} catch (error) {
  console.error(`[ai:dev:${command}] ${error instanceof Error ? error.message : String(error)}`);
  process.exitCode = 1;
}
