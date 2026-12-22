#!/usr/bin/env node
/**
 * Export a clean, standalone, AGPL-3.0 Open-Source Community Edition tree of Xuanyu
 * from committed Git blobs (never picking up untracked local files or secrets).
 *
 * Strips commercial payment/membership/cosmetics/16688/admin/cloud-ops files,
 * injects minimal no-op stubs for lazy commercial routes so TypeScript/Vite/Site builds
 * pass cleanly out of the box, rewrites env/scripts to Local-First OSS defaults,
 * and audits every exported text file against private/secret leakage patterns.
 *
 * Usage:
 *   node scripts/oss/export-community.mjs --out <target-dir> [--rev HEAD]
 */

import { execFileSync, spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");

const EXCLUDED_PREFIXES = [
  ".agents/",
  ".claude/",
  ".impeccable/",
  ".oil-ui/",
  ".taste-skill/",
  "acceptance/",
  "apps/harmony/",
  "apps/android/screenshots/",
  "apps/android/app/build/",
  "apps/android/.gradle/",
  "apps/android/app/src/main/java/app/xuanyu/client/wxapi/",
  "apps/android/app/src/main/assets/web/",
  "artifacts/",
  ".artifacts/",
  "backend/cloud-go/",
  "deploy/ai-postgres/",
  "deploy/cloud-account/",
  "deploy/cloud-go/",
  "deploy/mailpit/",
  "deploy/public-web/",
  "deploy/windows-updater/",
  "docs/archive/",
  "docs/ops/",
  "docs/parity/",
  "docs/superpowers/",
  "docs/verification/",
  "promo/",
  "rust/server-rs/tests/goldens/",
  "scripts/ai-oracle/",
  "scripts/archive/",
  "scripts/backend-moira-oracle/",
  "scripts/parity/",
  "scripts/payment-parity/",
  "scripts/reference-test-workflow/",
  "web/dist/",
  "web/dist-android/",
  "site/dist/",
  "web/src-tauri/test-data/",
  "web/src/membership/",
  "web/src/pages/community/",
];

const KEPT_RUST_RUNTIME_DATA = new Set([
  "rust/xuanyu-cnyibu/test-data/feigong-original-source-constants.json",
  "rust/xuanyu-cnyibu/test-data/guice-full-remainder-original-source-constants.json",
  "rust/xuanyu-cnyibu/test-data/guice-qi-yanshu-dading-source-constants.json",
  "rust/xuanyu-cnyibu/test-data/guice-xiaoliuren-original-source-constants.json",
  "rust/xuanyu-qimen/test-data/qimen-fa-p1-original-windows-tables.json",
  "rust/xuanyu-qimen/test-data/qimen-fa-p3-original-windows-tables.json",
  "rust/xuanyu-qimen/test-data/qimen-jinhan-windows-original-source-tables.json",
  "rust/xuanyu-qimen/test-data/qimen-python-kinqimen-source-tables.json",
  "rust/xuanyu-qimen/test-data/qimen-settings-source-windows-tables.json",
  "rust/xuanyu-qimen/test-data/qimen-shensha-original-source-tables.json",
  "rust/xuanyu-shusuan/test-data/shusuan-canping-original-texts.json",
  "rust/xuanyu-shusuan/test-data/shusuan-heluo-judgement-source-tables.json",
  "rust/xuanyu-shusuan/test-data/shusuan-heluo-source-names-and-texts.json",
  "rust/xuanyu-shusuan/test-data/shusuan-heluo-year-nayin-original-source.json",
  "rust/xuanyu-shusuan/test-data/shusuan-shaozi-foundations-source-data.json",
  "rust/xuanyu-shusuan/test-data/shusuan-shaozi-natal-static-source.json",
  "rust/xuanyu-shusuan/test-data/shusuan-zhengchuan-liuqin-original-static.json",
  "rust/xuanyu-shusuan/test-data/shusuan-zhengchuan-liuqin-xingshi-original-static.json",
]);

const EXCLUDED_EXACT = new Set([
  "AGENTS.md",
  "apps/android/runtime-account.private.txt",
  "apps/android/verify-runtime.py",
  "apps/android/app/src/main/java/app/xuanyu/client/NativePayments.kt",
  "apps/android/app/src/main/java/app/xuanyu/client/PendingWechatPayment.kt",
  "apps/android/app/src/test/java/app/xuanyu/client/PendingWechatPaymentTest.kt",
  "deploy/local-dev-stack.env.example",
  "rust/xuanyu-core/resources/xuanshi/editorial.sqlite",
  "rust/xuanyu-core/resources/xuanshi/public_data.sqlite",
  "web/public/astrodata/astrodata-aa.sqlite.gz",
  "scripts/admin-launcher.mjs",
  "scripts/dev-launcher.mjs",
  "scripts/tests/dev-launcher.test.mjs",
  "scripts/tests/go-backend-hot-reload.test.mjs",
  "start-admin.cmd",
  "web/src/Membership.tsx",
  "web/src/orderStatus.ts",
  "web/src/ai/AiSubscriptionPlansPanel.tsx",
  "web/src/ai/AiSubscriptionTierCards.tsx",
  "web/src/ai/subscriptionPlanModels.ts",
  "web/tests/ai-connectivity-and-subscription.test.tsx",
  "web/tests/app.test.tsx",
  "web/tests/mental-model-spaces-upgrade.test.tsx",
  "web/tests/tanstack-form-valibot.test.tsx",
  "web/tests/tanstack-query-auth-mutations.test.tsx",
  "web/tests/v316-verify-kernel.test.ts",
]);

const EXCLUDED_REGEXES = [
  /^rust\/[^/]+\/test-data\//,
  /^scripts\/.*(record-oracle|record-contract-).*\.(py|mjs|cjs|js)$/i,
  /^web\/tests\/.*(membership|alipay|cosmetic|community|subscription|storefront|commerce|payment|xingshe)/i,
];

const FORBIDDEN_LEAK_PATTERNS = [
  { label: "production server IP", regex: /123\.58\.205\.183/ },
  { label: "local Windows user path", regex: /C:\\Users\\mi\\Desktop/i },
  { label: "private Codeup remote", regex: /codeup\.aliyun\.com/i },
  { label: "private SSH key name", regex: /horosa_xuanyu_ed25519/i },
  { label: "sandbox secret file", regex: /\.alipay-sandbox\.json/i },
  { label: "commercial 16688 gateway", regex: /16688\.com\.cn/i },
  { label: "embedded private key PEM", regex: /-----BEGIN [A-Z ]*PRIVATE KEY-----/ },
];

const OSS_STUB_FILES = {
  "web/src/Membership.tsx": `export function Membership(_props?: Record<string, unknown>) {
  return null;
}
`,
  "web/src/membership/AlipayReturnPage.tsx": `export function AlipayReturnPage(_props?: Record<string, unknown>) {
  return null;
}
`,
  "web/src/pages/community/CommunityPage.tsx": `export function CommunityPage(_props?: { onLaunchTechnique?: (tk: string) => void; [key: string]: unknown }) {
  return null;
}
`,
  "web/src/pages/community/ShareToCommunityButton.tsx": `export function ShareToCommunityButton(_props?: Record<string, unknown>) {
  return null;
}
`,
  "web/src/pages/community/communityApi.ts": `export interface PendingChartDraft {
  technique: string;
  title: string;
  body: string;
  chartSnapshot: Record<string, unknown>;
}

export function validateCommunityText(_parts: string[]): string | null {
  return null;
}

export function savePendingChartDraft(_draft: PendingChartDraft): void {}

export function consumePendingChartDraft(): PendingChartDraft | null {
  return null;
}
`,
  "web/src/ai/AiSubscriptionExtras.tsx": `export function AiSubscriptionCompareSection(_props?: { defaultOpen?: boolean }) {
  return null;
}

export function AiSubscriptionFaqSection() {
  return null;
}
`,
  "web/src/ai/AiSubscriptionPassAndTools.tsx": `export function AiSubscriptionQuotaCard(_props?: Record<string, unknown>) {
  return null;
}

export function AiSubscriptionModelWeights(_props?: { models: readonly unknown[] }) {
  return null;
}

export function AiSubscriptionRedeemCard(_props?: Record<string, unknown>) {
  return null;
}
`,
  "web/src/settings/SettingsMembershipCard.tsx": `import type { Session } from "../types";

export interface SettingsMembershipCardProps {
  session: Session | null;
  onOpenSubscription?: () => void;
  onNavigate?: (page: string) => void;
  onClose?: () => void;
}

export function SettingsMembershipCard(_props: SettingsMembershipCardProps) {
  return null;
}
`,
  "web/src/cosmetics/TryOnFloatingBanner.tsx": `export function TryOnFloatingBanner(_props?: Record<string, unknown>) {
  return null;
}
`,
  "deploy/README.md": `# Xuanyu Open-Source Community Edition Deployment

Self-host Xuanyu locally or on any server with Docker Compose:

\`\`\`bash
docker compose up -d --build
\`\`\`

- Web App: \`http://127.0.0.1:8080/app/\`
- Brand Site: \`http://127.0.0.1:8080/\`
- Nginx config: [deploy/oss/nginx.conf](./oss/nginx.conf)

All 29 metaphysical calculation engines run locally in browser WASM / Rust core, and AI Q&A connects directly to your own OpenAI-compatible API key or local Ollama endpoint (BYOK).
`,
  "web/src/ai/AiSubscriptionPlansPanel.tsx": `export interface AiSubscriptionPlansPanelProps {
  session?: unknown;
  onLogin?: () => void;
  onSubscriptionChanged?: () => void;
  onOrderReceipt?: (order: unknown) => void;
  onOpenCheckout?: (order: unknown) => void;
  orders?: readonly unknown[];
  compact?: boolean;
}

export function AiSubscriptionPlansPanel(_props: AiSubscriptionPlansPanelProps) {
  return null;
}
`,
  "web/.env.production": `VITE_XUANYU_EDITION=oss
VITE_CLOUD_ACCOUNT_ENABLED=false
VITE_COMMUNITY_ENABLED=false
VITE_COMMERCIAL_ENABLED=false
VITE_HOSTED_CLOUD_AI_ENABLED=false
VITE_CLOUD_ARCHIVES_ENABLED=false
VITE_CLOUD_CONVERSATION_SYNC_ENABLED=false
VITE_CLOUD_LEGACY_JOBS_ENABLED=false
`,
  "web/.env.development": `VITE_XUANYU_EDITION=oss
VITE_CLOUD_ACCOUNT_ENABLED=false
VITE_COMMUNITY_ENABLED=false
VITE_COMMERCIAL_ENABLED=false
VITE_HOSTED_CLOUD_AI_ENABLED=false
VITE_CLOUD_ARCHIVES_ENABLED=false
VITE_CLOUD_CONVERSATION_SYNC_ENABLED=false
VITE_CLOUD_LEGACY_JOBS_ENABLED=false
`,
};

const TEXT_EXTENSIONS = new Set([
  ".md", ".ts", ".tsx", ".js", ".mjs", ".cjs", ".json", ".jsonc",
  ".css", ".html", ".yml", ".yaml", ".toml", ".rs", ".py", ".sh",
  ".cmd", ".ps1", ".txt", ".conf", ".env", ".example", ".webmanifest",
]);

function parseArgs(argv) {
  let outDir = "";
  let rev = "HEAD";
  let workingTree = false;
  for (let i = 2; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "--out" && argv[i + 1]) {
      outDir = path.resolve(argv[++i]);
    } else if (arg === "--rev" && argv[i + 1]) {
      rev = argv[++i];
    } else if (arg === "--working-tree") {
      workingTree = true;
    }
  }
  if (!outDir) {
    console.error("Usage: node scripts/oss/export-community.mjs --out <dir> [--rev HEAD] [--working-tree]");
    process.exit(2);
  }
  return { outDir, rev, workingTree };
}

function shouldExclude(relPath) {
  if (KEPT_RUST_RUNTIME_DATA.has(relPath)) return false;
  if (EXCLUDED_EXACT.has(relPath)) return true;
  if (EXCLUDED_PREFIXES.some((prefix) => relPath.startsWith(prefix))) return true;
  if (EXCLUDED_REGEXES.some((re) => re.test(relPath))) return true;
  if (relPath.startsWith("web/public/astrodata-aa.sqlite")) return true;
  return false;
}

function sanitizePackageJson(raw) {
  const pkg = JSON.parse(raw);
  const removedScriptPrefixes = [
    "dev:admin", "dev:hot", "dev:status", "ai:dev:", "typecheck:cloud", "cloud:", "check:arch:go",
    "parity:", "verify:reference", "test:reference", "backend:sync",
  ];
  const nextScripts = {};
  for (const [key, val] of Object.entries(pkg.scripts ?? {})) {
    if (removedScriptPrefixes.some((p) => key.startsWith(p))) continue;
    if (typeof val === "string" && (val.includes("backend/cloud-go") || val.includes("cloud-account"))) continue;
    nextScripts[key] = val;
  }
  nextScripts["docker:up"] = "docker compose up --build";
  pkg.scripts = nextScripts;
  return `${JSON.stringify(pkg, null, 2)}\n`;
}

function sanitizeGitattributes(raw) {
  return raw
    .split(/\r?\n/)
    .filter((line) => !line.includes("filter=lfs"))
    .join("\n");
}

function sanitizeGitignore(raw) {
  return raw
    .split(/\r?\n/)
    .filter((line) => !line.includes(".alipay-sandbox.json") && line.trim() !== "/web/tests/fixtures/*.json")
    .join("\n");
}

function sanitizeBridgeTs(raw) {
  return raw.replace(
    /const hosts = new Set\(\[[\s\S]*?export function trustedPaymentUrl\([\s\S]*?\n\}/,
    "export function trustedPaymentUrl(_value: string) {\n  return false;\n}",
  );
}

function sanitizeKintaiyiTables(raw) {
  return raw.replace(/"base":"C:\\\\Users\\\\mi\\\\Desktop\\\\[^"]*"/i, '"base":"vendor/kintaiyi/src/kintaiyi"');
}

function sanitizeLocalSourceField(raw) {
  return raw.replace(/"source":"C:\\\\Users\\\\mi\\\\Desktop\\\\[^"]*"/i, '"source":"fixtures/heluoLocal.js"');
}

function sanitizeAndroidBuildGradle(raw) {
  return raw
    .split(/\r?\n/)
    .filter((line) => !line.includes("wechat-sdk-android") && !line.includes("alipaysdk-android"))
    .join("\n");
}

function sanitizeAndroidManifest(raw) {
  return raw
    .replace(/\s*<queries>[\s\S]*?<\/queries>\s*/g, "\n    ")
    .replace(/\s*<activity[^>]*WXPayEntryActivity[^>]*\/>\s*/g, "\n");
}

function sanitizeAndroidMainActivity(raw) {
  return raw
    .replace(/\s*private val paymentOwner = Any\(\)\r?\n/, "\n")
    .replace(
      /\s*"pay" -> NativePayments\.start\([\s\S]*?reply\.postMessage\(response\.toString\(\)\)\r?\n\s*\}\r?\n/,
      '\n                    "pay" -> reply.postMessage(JSONObject().put("id", id).put("ok", false).put("error", JSONObject().put("code", "OSS_OFFLINE").put("message", "开源离线版不包含付费功能")).toString())\n',
    )
    .replace(/\s*NativePayments\.cancelOwner\(paymentOwner\)\r?\n/, "\n");
}

function sanitizeAndroidNavigationPolicy(raw) {
  return raw
    .replace(
      /private val trusted16688Label[\s\S]*?fun external\(url: String\): Boolean = runCatching \{[\s\S]*?\}\.getOrDefault\(false\)/,
      `fun external(url: String): Boolean = runCatching {
        val u = URI(url)
        val host = u.host?.lowercase()
        val hosts = setOf("github.com", "xuanyu.app")
        u.scheme == "https" && host in hosts && u.userInfo == null && (u.port == -1 || u.port == 443)
    }.getOrDefault(false)`,
    );
}

function sanitizeAndroidNavigationPolicyTest(raw) {
  return raw
    .replace(/https:\/\/[^"]*16688\.com\.cn[^"]*/g, "https://github.com/dingyou349/xuanyu")
    .replace(/https:\/\/[^"]*alipay\.com[^"]*/g, "https://github.com/dingyou349/xuanyu/releases")
    .replace(/https:\/\/[^"]*weixin\.qq\.com[^"]*/g, "https://xuanyu.app");
}

function sanitizeTauriConf(raw) {
  return raw
    .replace(/\s+https:\/\/\*\.alipay\.com/g, "")
    .replace(/\s+https:\/\/\*\.alipaydev\.com/g, "")
    .replace(/\s+https:\/\/ai6666\.com/g, "")
    .replace(/\s+https:\/\/pay\.ai6666\.com/g, "")
    .replace(/\s+https:\/\/\*\.16688\.com\.cn/g, "");
}

function processGitBlobsInBatches(entries, onBlob) {
  const MAX_BATCH_COUNT = 150;
  const MAX_BATCH_BYTES = 32 * 1024 * 1024;
  let idx = 0;
  while (idx < entries.length) {
    const batch = [];
    let batchBytes = 0;
    while (idx < entries.length && batch.length < MAX_BATCH_COUNT) {
      const next = entries[idx];
      if (batch.length > 0 && batchBytes + next.size > MAX_BATCH_BYTES) break;
      batch.push(next);
      batchBytes += next.size;
      idx++;
    }
    const input = batch.map((e) => e.blob).join("\n") + "\n";
    const proc = spawnSync("git", ["cat-file", "--batch"], {
      cwd: ROOT,
      input,
      maxBuffer: 256 * 1024 * 1024,
    });
    if (proc.status !== 0) {
      throw new Error(`git cat-file --batch failed (status=${proc.status}, err=${proc.error?.message || proc.stderr?.toString("utf8")})`);
    }
    const buf = proc.stdout;
    let offset = 0;
    for (const entry of batch) {
      const nl = buf.indexOf(0x0a, offset);
      if (nl === -1) throw new Error(`Malformed git cat-file header for ${entry.path}`);
      const header = buf.subarray(offset, nl).toString("utf8").split(" ");
      const size = Number(header[2]);
      const start = nl + 1;
      const end = start + size;
      onBlob(entry, buf.subarray(start, end));
      offset = end + 1;
    }
  }
}

function isTextFile(relPath) {
  const base = path.posix.basename(relPath);
  if (base === "Dockerfile" || base === "LICENSE" || base.startsWith(".env") || base === ".gitignore" || base === ".gitattributes") return true;
  return TEXT_EXTENSIONS.has(path.posix.extname(relPath).toLowerCase());
}

function main() {
  const { outDir, rev, workingTree } = parseArgs(process.argv);
  const selected = [];
  let excludedCount = 0;
  let totalBytes = 0;

  if (workingTree) {
    const trackedRaw = execFileSync("git", ["ls-files", "-z", "--cached", "--others", "--exclude-standard"], {
      cwd: ROOT,
      maxBuffer: 64 * 1024 * 1024,
    });
    const paths = trackedRaw.toString("utf8").split("\0").filter(Boolean);
    for (const relPath of paths) {
      if (relPath.startsWith("artifacts/") || relPath.startsWith(".artifacts/") || relPath.startsWith(".data/")) {
        excludedCount++;
        continue;
      }
      if (shouldExclude(relPath)) {
        excludedCount++;
        continue;
      }
      const abs = path.join(ROOT, relPath);
      if (!fs.existsSync(abs) || !fs.statSync(abs).isFile()) continue;
      const size = fs.statSync(abs).size;
      totalBytes += size;
      selected.push({ mode: "100644", blob: null, size, path: relPath, absPath: abs });
    }
  } else {
    const rawTree = execFileSync("git", ["ls-tree", "-r", "-l", "-z", rev], { cwd: ROOT, maxBuffer: 64 * 1024 * 1024 });
    const rawEntries = rawTree.toString("utf8").split("\0").filter(Boolean);
    for (const line of rawEntries) {
      const tabIdx = line.indexOf("\t");
      if (tabIdx === -1) continue;
      const meta = line.slice(0, tabIdx).trim().split(/\s+/);
      const [mode, kind, blob, sizeStr] = meta;
      const relPath = line.slice(tabIdx + 1);
      if (kind !== "blob") continue;
      if (shouldExclude(relPath)) {
        excludedCount++;
        continue;
      }
      const size = Number(sizeStr) || 0;
      totalBytes += size;
      selected.push({ mode, blob, size, path: relPath });
    }
  }

  console.log(
    `Selected ${selected.length} blobs (${(totalBytes / (1024 * 1024)).toFixed(1)} MB) from ${workingTree ? "working-tree" : rev} (excluded ${excludedCount} commercial/ops/internal/oracle files).`,
  );

  if (fs.existsSync(outDir)) {
    for (const item of fs.readdirSync(outDir)) {
      if (item === ".git") continue;
      fs.rmSync(path.join(outDir, item), { recursive: true, force: true });
    }
  } else {
    fs.mkdirSync(outDir, { recursive: true });
  }

  const leaks = [];

  const writeAndAudit = (relPath, data, executable = false) => {
    const target = path.join(outDir, relPath);
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.writeFileSync(target, data);
    if (executable && process.platform !== "win32") {
      fs.chmodSync(target, 0o755);
    }
    if (isTextFile(relPath) && relPath !== "scripts/oss/export-community.mjs") {
      const text = Buffer.isBuffer(data) ? data.toString("utf8") : String(data);
      for (const rule of FORBIDDEN_LEAK_PATTERNS) {
        if (rule.regex.test(text)) {
          leaks.push(`${relPath}: matched forbidden pattern [${rule.label}]`);
        }
      }
    }
  };

  let skippedParityTests = 0;
  const PARITY_TEST_IMPORT_RE =
    /(?:\.\.\/)+rust\/[^/]+\/test-data\/|(?:\.\.\/)+docs\/parity\/|helpers\/qimenReference|pages\/community\/(?!CommunityPage|ShareToCommunityButton|communityApi)|\/membership\/(?!AlipayReturnPage)|subscriptionPlanModels/;

  const handleEntry = (entry, rawContent) => {
    if (Object.prototype.hasOwnProperty.call(OSS_STUB_FILES, entry.path)) return;
    if (
      entry.path === "web/tests/helpers/qimenReference.ts" ||
      (entry.path.startsWith("web/tests/") &&
        /\.(ts|tsx|js|mjs)$/.test(entry.path) &&
        PARITY_TEST_IMPORT_RE.test(rawContent.toString("utf8")))
    ) {
      skippedParityTests++;
      return;
    }
    let content = rawContent;
    if (entry.path === "package.json") {
      content = Buffer.from(sanitizePackageJson(content.toString("utf8")), "utf8");
    } else if (entry.path === ".gitattributes") {
      content = Buffer.from(sanitizeGitattributes(content.toString("utf8")), "utf8");
    } else if (entry.path === ".gitignore") {
      content = Buffer.from(sanitizeGitignore(content.toString("utf8")), "utf8");
    } else if (entry.path === "web/src/bridge.ts") {
      content = Buffer.from(sanitizeBridgeTs(content.toString("utf8")), "utf8");
    } else if (entry.path === "rust/kintaiyi/data/tables.json") {
      content = Buffer.from(sanitizeKintaiyiTables(content.toString("utf8")), "utf8");
    } else if (entry.path === "web/tests/fixtures/heluo-native-period-original-ui.json") {
      content = Buffer.from(sanitizeLocalSourceField(content.toString("utf8")), "utf8");
    } else if (entry.path === "apps/android/app/build.gradle.kts") {
      content = Buffer.from(sanitizeAndroidBuildGradle(content.toString("utf8")), "utf8");
    } else if (entry.path === "apps/android/app/src/main/AndroidManifest.xml") {
      content = Buffer.from(sanitizeAndroidManifest(content.toString("utf8")), "utf8");
    } else if (entry.path === "apps/android/app/src/main/java/app/xuanyu/client/MainActivity.kt") {
      content = Buffer.from(sanitizeAndroidMainActivity(content.toString("utf8")), "utf8");
    } else if (entry.path === "apps/android/app/src/main/java/app/xuanyu/client/NavigationPolicy.kt") {
      content = Buffer.from(sanitizeAndroidNavigationPolicy(content.toString("utf8")), "utf8");
    } else if (entry.path === "apps/android/app/src/test/java/app/xuanyu/client/NavigationPolicyTest.kt") {
      content = Buffer.from(sanitizeAndroidNavigationPolicyTest(content.toString("utf8")), "utf8");
    } else if (entry.path === "web/src-tauri/tauri.conf.json") {
      content = Buffer.from(sanitizeTauriConf(content.toString("utf8")), "utf8");
    }
    writeAndAudit(entry.path, content, entry.mode === "100755");
  };

  if (workingTree) {
    for (const entry of selected) {
      handleEntry(entry, fs.readFileSync(entry.absPath));
    }
  } else {
    processGitBlobsInBatches(selected, handleEntry);
  }

  for (const [relPath, stubText] of Object.entries(OSS_STUB_FILES)) {
    writeAndAudit(relPath, Buffer.from(stubText, "utf8"));
  }

  if (leaks.length > 0) {
    console.error("SECURITY AUDIT FAILED — forbidden private references detected in OSS export:");
    for (const item of leaks) console.error("  - " + item);
    process.exit(1);
  }

  const required = [
    "LICENSE",
    "OPEN_SOURCE_NOTICES.md",
    "README.md",
    "README.en.md",
    "CONTRIBUTING.md",
    "SECURITY.md",
    "Dockerfile",
    "docker-compose.yml",
    "web/package.json",
    "site/package.json",
    "Cargo.toml",
  ];
  const missing = required.filter((f) => !fs.existsSync(path.join(outDir, f)));
  if (missing.length > 0) {
    console.error("EXPORT INCOMPLETE — missing required OSS files:", missing.join(", "));
    process.exit(1);
  }

  console.log(
    `OSS Community Edition exported cleanly to ${outDir} (0 security leaks, skipped ${skippedParityTests} internal parity tests, all required files present).`,
  );
}

main();
