#!/usr/bin/env node
/** Seed the bazi-pithy (八字规则) inventory + contract. */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../..");
const item = (key, aspect, description, notes = "", precision = "C3") => ({
  id: `HB.DESTINY.BAZI_PITHY.${aspect}.${key}`, domain: "DESTINY", technique: "bazi-pithy", subTechnique: null, tab: null,
  aspect, description, sourceRef: "astrostudyui/src/utils/helper.js", uiRef: null,
  contractRef: "acceptance/contracts/bazi-pithy.contract.json", precisionClass: aspect === "ERROR" ? "C6" : precision,
  status: "unverified", owner: "TBD", oracleCaseIds: [], evidence: [], notes,
});
const items = [
  item("LINES", "INPUT", "条文数组与每行条数"),
  item("OUTPUT", "OUTPUT", "按行合并文本（，连接、。收尾）"),
  item("N.1", "BRANCH", "每行 1 条", "option=howmanyLines; value=1", "C0"),
  item("N.2", "BRANCH", "每行 2 条", "option=howmanyLines; value=2", "C0"),
  item("N.3", "BRANCH", "每行 3 条", "option=howmanyLines; value=3", "C0"),
  item("DEFAULT", "BRANCH", "缺省每行 2 条", "option=howmanyLines; value=default", "C0"),
];
const inventory = { schemaVersion: 1, technique: "bazi-pithy", displayName: "八字规则（条文合并）",
  oracleTarget: { product: "Horosa Web", version: "3.11.3", environment: "original helper.twoTextOneLine (fixture)", oraclePackId: "horosa-web-3.11.3-bazi-pithy-local-js" },
  generatedAt: new Date().toISOString(), generatedBy: "acceptance/inventory/tools/build-bazi-pithy.mjs", sourceRoots: ["astrostudyui/src/utils/helper.js"], items };
const contract = { contractVersion: 1, technique: "bazi-pithy", displayName: "八字规则（条文合并）", status: "draft",
  generatedBy: "acceptance/inventory/tools/build-bazi-pithy.mjs",
  oracleTarget: { product: "Horosa Web", version: "3.11.3", oraclePackId: "horosa-web-3.11.3-bazi-pithy-local-js" },
  inputs: { ary: { type: "array", precision: "C3" }, howmanyLines: { type: "integer", precision: "C0" } },
  outputs: { lines: { type: "array", precision: "C3" } },
  branches: [{ id: "BR.BAZI_PITHY.HOWMANY_LINES", option: "howmanyLines", values: ["1", "2", "3", "default"], precision: "C0" }],
  errors: [], sideEffects: { storage: [], network: [], random: false, files: [], aiSnapshot: false } };
fs.writeFileSync(path.join(ROOT, "acceptance/inventory/techniques/bazi-pithy.json"), JSON.stringify(inventory, null, 2) + "\n");
fs.writeFileSync(path.join(ROOT, "acceptance/contracts/bazi-pithy.contract.json"), JSON.stringify(contract, null, 2) + "\n");
console.log(`wrote bazi-pithy inventory=${items.length}`);
