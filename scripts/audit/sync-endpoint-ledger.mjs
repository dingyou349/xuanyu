#!/usr/bin/env node
/**
 * 把现场台账 .artifacts/endpoint-coverage.json 冻结成入库快照 docs/contract/endpoint-ledger.v1.json。
 *
 * 为什么需要快照：.artifacts/ 被 .gitignore 整目录忽略，而 openapi.v1.json 的
 * x-pc-source-surface 逐条记录这 162 条旧 PC 核心端点。若基线只存在 .artifacts 里，
 * 洁检出（CI/新机器）上若只有计数，冻结面会失去逐条证据。
 * 台账快照与独立维护的 OpenAPI 快照由契约校验器逐条对照。
 *
 * 用法：
 *   node scripts/audit/endpoint-coverage.mjs --write   # 先刷新现场台账（需要 .data/pc-core-build-spike/source）
 *   node scripts/audit/sync-endpoint-ledger.mjs        # 再冻结成快照
 *   手动审阅并同步 openapi.v1.json 的 x-pc-source-surface，再运行 pnpm check:contract
 */
import { existsSync, readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { dirname, join, resolve, relative } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..");
const LIVE_FILE = join(ROOT, ".artifacts", "endpoint-coverage.json");
const SNAPSHOT_FILE = join(ROOT, "docs", "contract", "endpoint-ledger.v1.json");

const rel = (p) => relative(ROOT, p).split("\\").join("/");

if (!existsSync(LIVE_FILE)) {
  process.stderr.write("[ledger] 现场台账不存在：" + rel(LIVE_FILE) + "\n");
  process.stderr.write("[ledger] 先运行：node scripts/audit/endpoint-coverage.mjs --write\n");
  process.exit(1);
}

const live = JSON.parse(readFileSync(LIVE_FILE, "utf8"));
const rows = (live.rows || []).map((row) => ({
  controller: row.controller,
  path: row.path,
  status: row.status,
  ...(Array.isArray(row.kinds) && row.kinds.length ? { kinds: row.kinds } : {}),
}));

const snapshot = {
  $comment:
    "旧 PC 核心端点冻结面（162 条）。由 scripts/audit/sync-endpoint-ledger.mjs 从现场台账冻结，禁止手改。" +
    "openapi.v1.json 的 x-pc-source-surface 与其逐条对照；.artifacts/ 不入库，故此处为其版本库副本。",
  source: ".artifacts/endpoint-coverage.json",
  producer: "scripts/audit/endpoint-coverage.mjs --write",
  generatedAt: live.generatedAt,
  totals: live.totals,
  counts: live.counts,
  decisions: live.decisions,
  rows,
};

mkdirSync(dirname(SNAPSHOT_FILE), { recursive: true });
writeFileSync(SNAPSHOT_FILE, JSON.stringify(snapshot, null, 2) + "\n", "utf8");
process.stdout.write(
  "[ledger] 已冻结 " + rel(SNAPSHOT_FILE) + "：rows=" + rows.length +
    "（totals.endpoints=" + (live.totals && live.totals.endpoints) + "，generatedAt=" + live.generatedAt + "）\n",
);
