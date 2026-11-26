#!/usr/bin/env node
/** Seed the canping (数算·参评) inventory + contract from the original JS source oracle. */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../..");
const source = require(path.join(ROOT, "rust/horosa-shusuan/test-data/shusuan-canping-source-oracle.json"));
const annual = require(path.join(ROOT, "rust/horosa-shusuan/test-data/shusuan-canping-annual-source-oracle.json"));
const SOURCE = "utils/canpingLocal.js";
const item = (key, aspect, description, precision = "C3") => ({
  id: `HB.DESTINY.CANPING.${aspect}.${key}`, domain: "DESTINY", technique: "canping", subTechnique: null, tab: null,
  aspect, description, sourceRef: SOURCE, uiRef: null,
  contractRef: "acceptance/contracts/canping.contract.json", precisionClass: precision,
  status: "unverified", owner: "TBD", oracleCaseIds: [], evidence: [], notes: "",
});
const sourceIds = source.cases.map((_, i) => `canping-source-${String(i).padStart(3, "0")}`);
const annualIds = annual.cases.map((_, i) => `canping-annual-${String(i).padStart(3, "0")}`);
const items = [
  item("FOUR_PILLARS", "INPUT", "四柱/性别/取法/大运法/起运/农历日期/八字大运入参", "C0"),
  item("BENMING", "OUTPUT", "本命数/元素/部件/顺逆数"),
  item("VERSES", "OUTPUT", "顺逆条文（原版语料）"),
  item("DAYUN", "OUTPUT", "大运序列"),
  item("QIYUN", "OUTPUT", "起运岁数/年月（农历日期推）"),
  item("LIUNIAN", "OUTPUT", "流年逐年序列（年龄/干支/条文）"),
];
const map = {
  FOUR_PILLARS: sourceIds,
  BENMING: sourceIds,
  VERSES: sourceIds,
  DAYUN: sourceIds,
  QIYUN: sourceIds,
  LIUNIAN: annualIds,
};
for (const it of items) it.oracleCaseIds = map[it.id.split(".").pop()] || [];
const inventory = { schemaVersion: 1, technique: "canping", displayName: "参评",
  oracleTarget: { product: "Horosa Web", version: "3.11.3", environment: "original canpingLocal.js executed by esbuild (fixture)", oraclePackId: "horosa-web-3.11.3-canping-local-js" },
  generatedAt: new Date().toISOString(), generatedBy: "acceptance/inventory/tools/build-canping.mjs", sourceRoots: [SOURCE], items };
const contract = { contractVersion: 1, technique: "canping", displayName: "参评", status: "draft",
  generatedBy: "acceptance/inventory/tools/build-canping.mjs",
  oracleTarget: { product: "Horosa Web", version: "3.11.3", oraclePackId: "horosa-web-3.11.3-canping-local-js" },
  inputs: {
    yearGz: { type: "string", precision: "C0" }, monthBranch: { type: "string", precision: "C0" },
    dayBranch: { type: "string", precision: "C0" }, hourBranch: { type: "string", precision: "C0" },
    gender: { type: "string", precision: "C0" }, method: { type: "string", precision: "C0" },
    dayunRule: { type: "string", precision: "C0" }, qiyunAge: { type: "number", precision: "C0" },
    lunarMonth: { type: "number", precision: "C0" }, lunarDay: { type: "number", precision: "C0" },
  },
  outputs: {
    benming: { type: "object", precision: "C3" }, verses: { type: "object", precision: "C3" },
    dayun: { type: "array", precision: "C3" }, qiyun: { type: "object", precision: "C3" },
    liunian: { type: "array", precision: "C3" },
  },
  branches: [], errors: [],
  sideEffects: { storage: [], network: [], files: [], random: false, aiSnapshot: true } };
fs.writeFileSync(path.join(ROOT, "acceptance/inventory/techniques/canping.json"), JSON.stringify(inventory, null, 2) + "\n");
fs.writeFileSync(path.join(ROOT, "acceptance/contracts/canping.contract.json"), JSON.stringify(contract, null, 2) + "\n");
console.log(`wrote canping inventory=${items.length} sourceCases=${sourceIds.length} annualCases=${annualIds.length}`);
