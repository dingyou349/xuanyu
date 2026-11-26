#!/usr/bin/env node
/** Seed the election (辅盘·择日盘) inventory + contract from the original-source fixture. */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../..");
const fixture = require(path.join(ROOT, "web/tests/fixtures/election-original-source-oracle.json"));
const SOURCE = "components/election/ElectionMain.js + ElectionJudgment.js";
const TEST = "web/tests/election-original-source-parity.test.ts";
const item = (key, aspect, description, precision = "C3") => ({
  id: `HB.DESTINY.ELECTION.${aspect}.${key}`, domain: "DESTINY", technique: "election", subTechnique: null, tab: null,
  aspect, description, sourceRef: SOURCE, uiRef: null,
  contractRef: "acceptance/contracts/election.contract.json", precisionClass: precision,
  status: "unverified", owner: "TBD", oracleCaseIds: [], evidence: [], notes: "",
});
const GROUP = (name) => fixture.cases.filter((c) => c.module === name).map((_, i) => `election-${name}-${String(i).padStart(3, "0")}`);
const items = [
  item("CHART", "INPUT", "本命盘输入（/chart Result 同形）", "C0"),
  item("MUNDANE_SET", "INPUT", "时势合参输入（入境/朔望/食）", "C0"),
  item("REPORT", "OUTPUT", "runElection 总评（分数/等级/标题/代价/基础分）"),
  item("NATAL_INTEGRATION", "OUTPUT", "本命过运合参"),
  item("HARD_FLAGS", "OUTPUT", "硬伤/红线"),
  item("RULE_PACKS", "OUTPUT", "用事条件包"),
  item("SCORING", "OUTPUT", "评分与分级"),
  item("MODULES", "OUTPUT", "专题模块"),
  item("DIGNITY", "OUTPUT", "行星尊贵报告"),
  item("LOTS", "OUTPUT", "阿拉伯点（赫尔墨斯/专题）"),
  item("CONSIDERATIONS", "OUTPUT", "七衡考量"),
  item("MOON", "OUTPUT", "月亮状态/空亡/增光"),
  item("RADICALITY", "OUTPUT", "卜卦合理性"),
  item("CONDITIONS", "OUTPUT", "用事条件判定"),
  item("RECEPTION", "OUTPUT", "接纳关系"),
  item("ASPECTS", "OUTPUT", "相位引擎"),
  item("STRUCTURE", "OUTPUT", "盘面结构/形状"),
  item("PARAMS", "OUTPUT", "择日参数归一化"),
  item("SCHOOLS", "OUTPUT", "西方流派"),
  item("ORB", "OUTPUT", "容许度策略"),
  item("WORKFLOW", "OUTPUT", "择日工作流"),
  item("SNAPSHOT", "OUTPUT", "AI 快照全文"),
  item("REFERENCE_TABLES", "OUTPUT", "参考表（行星时/旬/界/面/宿）"),
];
const groups = Object.fromEntries(items.map((it) => [it.id.split(".").pop(), []]));
for (const [key, moduleName] of Object.entries({
  CHART: null, MUNDANE_SET: "mundane", REPORT: "engine", NATAL_INTEGRATION: "natal",
  HARD_FLAGS: "flags", RULE_PACKS: "packs", SCORING: "scoring", MODULES: "modules",
  DIGNITY: "dignityReport", LOTS: "lots", CONSIDERATIONS: "considerations", MOON: "moon",
  RADICALITY: "radicality", CONDITIONS: "conditions", RECEPTION: "reception", ASPECTS: "aspects",
  STRUCTURE: "structure", PARAMS: "params", SCHOOLS: "schools", ORB: "orb", WORKFLOW: "workflow",
  SNAPSHOT: "snapshot", REFERENCE_TABLES: "ref",
})) {
  if (moduleName) groups[key] = GROUP(moduleName);
}
const chartIds = Object.keys(fixture.charts || {}).map((id) => `election-chart-${id}`);
groups.CHART = chartIds;
for (const it of items) it.oracleCaseIds = groups[it.id.split(".").pop()] || [];
const inventory = { schemaVersion: 1, technique: "election", displayName: "择日盘",
  oracleTarget: { product: "Horosa Web", version: "3.11.3", environment: "original ElectionMain/Judgment executed with esbuild (fixture)", oraclePackId: "horosa-web-3.11.3-election-local-js" },
  generatedAt: new Date().toISOString(), generatedBy: "acceptance/inventory/tools/build-election.mjs", sourceRoots: [SOURCE], items };
const contract = { contractVersion: 1, technique: "election", displayName: "择日盘", status: "draft",
  generatedBy: "acceptance/inventory/tools/build-election.mjs",
  oracleTarget: { product: "Horosa Web", version: "3.11.3", oraclePackId: "horosa-web-3.11.3-election-local-js" },
  inputs: { chart: { type: "object", precision: "C0" }, mundaneSet: { type: "object", precision: "C0" }, topic: { type: "string", precision: "C0" } },
  outputs: {
    report: { type: "object", precision: "C3" }, natal: { type: "object", precision: "C3" },
    hardFlags: { type: "array", precision: "C3" }, packs: { type: "object", precision: "C3" },
    scoring: { type: "object", precision: "C3" }, dignity: { type: "object", precision: "C3" },
    lots: { type: "array", precision: "C3" }, considerations: { type: "object", precision: "C3" },
    moon: { type: "object", precision: "C3" }, radicality: { type: "object", precision: "C3" },
    conditions: { type: "object", precision: "C3" }, reception: { type: "object", precision: "C3" },
    aspects: { type: "object", precision: "C3" }, structure: { type: "object", precision: "C3" },
    params: { type: "object", precision: "C3" }, schools: { type: "object", precision: "C3" },
    orb: { type: "object", precision: "C3" }, workflow: { type: "object", precision: "C3" },
    snapshot: { type: "string", precision: "C3" }, reference: { type: "object", precision: "C3" },
  },
  branches: [], errors: [],
  sideEffects: { storage: [], network: [], files: [], random: false, aiSnapshot: true } };
fs.writeFileSync(path.join(ROOT, "acceptance/inventory/techniques/election.json"), JSON.stringify(inventory, null, 2) + "\n");
fs.writeFileSync(path.join(ROOT, "acceptance/contracts/election.contract.json"), JSON.stringify(contract, null, 2) + "\n");
console.log(`wrote election inventory=${items.length} cases=${fixture.cases.length} charts=${chartIds.length}`);
