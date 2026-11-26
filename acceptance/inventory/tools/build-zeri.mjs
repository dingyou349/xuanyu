#!/usr/bin/env node
/** Seed the zeri (择日十技法引擎) inventory + contract from the original-source fixture. */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../..");
const fixture = require(path.join(ROOT, "web/tests/fixtures/zeri-original-source-oracle.json"));
const SOURCE = "components/zeri/* + 十技法 ScanEngine（原版逐字副本）";
const item = (key, aspect, description, precision = "C3") => ({
  id: `HB.DESTINY.ZERI.${aspect}.${key}`, domain: "DESTINY", technique: "zeri", subTechnique: null, tab: null,
  aspect, description, sourceRef: SOURCE, uiRef: null,
  contractRef: "acceptance/contracts/zeri.contract.json", precisionClass: precision,
  status: "unverified", owner: "TBD", oracleCaseIds: [], evidence: [], notes: "",
});
const casesOf = (groups) => fixture.cases
  .map((c, i) => ({ c, id: `zeri-${c.group}-${String(i).padStart(3, "0")}` }))
  .filter(({ c }) => groups.includes(c.group))
  .map(({ id }) => id);
const scansOf = (book) => fixture.scans
  .map((c, i) => ({ c, id: `zeri-scan-${c.book}-${String(i).padStart(3, "0")}` }))
  .filter(({ c }) => c.book === book)
  .map(({ id }) => id);
const items = [
  item("CHART", "INPUT", "本命盘输入（/chart Result 同形）", "C0"),
  item("CONDITION_TREE", "INPUT", "条件树/选项/时段输入", "C0"),
  item("CONDITION_TYPES", "OUTPUT", "条件类型编译与默认摘要"),
  item("FIELD_CHECK", "OUTPUT", "条件字段校验"),
  item("REGISTRY", "OUTPUT", "条件注册表/覆盖审计"),
  item("INTERVAL_OPS", "OUTPUT", "区间运算"),
  item("HOURLY_SHELL", "OUTPUT", "逐时扫描壳/墙钟换算"),
  item("EXPLAIN", "OUTPUT", "单时刻逐叶判读"),
  item("SANSHI_SPLIT", "OUTPUT", "三式选项拆分"),
  item("QIMEN_SCAN", "OUTPUT", "奇门逐时扫描"),
  item("HUANGLI_SCAN", "OUTPUT", "黄历逐日扫描"),
  item("BAZI_SCAN", "OUTPUT", "八字逐时扫描"),
  item("TAIYI_SCAN", "OUTPUT", "太乙逐时扫描"),
  item("ZIWEI_SCAN", "OUTPUT", "紫微逐日扫描"),
  item("LIURENG_SCAN", "OUTPUT", "六壬逐时扫描"),
  item("SANSHI_SCAN", "OUTPUT", "三式逐时扫描"),
  item("SNAPSHOT", "OUTPUT", "十技法择日 AI 快照全文"),
  item("SCHEME_STORE", "OUTPUT", "方案库读写"),
  item("ORCHESTRATOR", "OUTPUT", "扫描编排/进度/上限"),
];
const map = {
  CHART: ["zeri-input-realchart"],
  CONDITION_TREE: casesOf(["compile-tree"]),
  CONDITION_TYPES: casesOf(["compile-default", "leaf-summary"]),
  FIELD_CHECK: casesOf(["field-check"]),
  REGISTRY: casesOf(["registry-audit", "coverage", "options"]),
  INTERVAL_OPS: casesOf(["interval-ops"]),
  HOURLY_SHELL: casesOf(["hourly-shell"]),
  EXPLAIN: casesOf(["explain-text"]),
  SANSHI_SPLIT: casesOf(["sanshi-split"]),
  QIMEN_SCAN: scansOf("qimen"),
  HUANGLI_SCAN: scansOf("huangli").concat(casesOf(["huangli"])),
  BAZI_SCAN: scansOf("bazi"),
  TAIYI_SCAN: scansOf("taiyi"),
  ZIWEI_SCAN: scansOf("ziwei"),
  LIURENG_SCAN: scansOf("liureng"),
  SANSHI_SCAN: scansOf("sanshi"),
  SNAPSHOT: casesOf(["snapshot", "tianxing-snapshot"]),
  SCHEME_STORE: casesOf(["scheme-store"]),
  ORCHESTRATOR: fixture.orchestrator.map((_, i) => `zeri-orchestrator-${String(i).padStart(2, "0")}`),
};
for (const it of items) it.oracleCaseIds = map[it.id.split(".").pop()] || [];
const inventory = { schemaVersion: 1, technique: "zeri", displayName: "择日",
  oracleTarget: { product: "Horosa Web", version: "3.11.3", environment: "original zeri engines executed with esbuild (fixture)", oraclePackId: "horosa-web-3.11.3-zeri-local-js" },
  generatedAt: new Date().toISOString(), generatedBy: "acceptance/inventory/tools/build-zeri.mjs", sourceRoots: [SOURCE], items };
const contract = { contractVersion: 1, technique: "zeri", displayName: "择日", status: "draft",
  generatedBy: "acceptance/inventory/tools/build-zeri.mjs",
  oracleTarget: { product: "Horosa Web", version: "3.11.3", oraclePackId: "horosa-web-3.11.3-zeri-local-js" },
  inputs: { chart: { type: "object", precision: "C0" }, conditions: { type: "object", precision: "C0" }, range: { type: "object", precision: "C0" } },
  outputs: {
    conditions: { type: "object", precision: "C3" }, fieldCheck: { type: "object", precision: "C3" },
    registry: { type: "object", precision: "C3" }, intervals: { type: "object", precision: "C3" },
    explain: { type: "object", precision: "C3" }, scans: { type: "object", precision: "C3" },
    snapshot: { type: "string", precision: "C3" }, schemeStore: { type: "object", precision: "C3" },
    orchestrator: { type: "object", precision: "C3" },
  },
  branches: [], errors: [],
  sideEffects: { storage: ["schemeStore"], network: [], files: [], random: false, aiSnapshot: true } };
fs.writeFileSync(path.join(ROOT, "acceptance/inventory/techniques/zeri.json"), JSON.stringify(inventory, null, 2) + "\n");
fs.writeFileSync(path.join(ROOT, "acceptance/contracts/zeri.contract.json"), JSON.stringify(contract, null, 2) + "\n");
console.log(`wrote zeri inventory=${items.length} cases=${fixture.cases.length} scans=${fixture.scans.length} orchestrator=${fixture.orchestrator.length}`);
