#!/usr/bin/env node
/** Seed the guasym (八卦类象) inventory + contract. */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../..");
const item = (key, aspect, description) => ({
  id: `HB.DESTINY.GUASYM.${aspect}.${key}`, domain: "DESTINY", technique: "guasym", subTechnique: null, tab: null,
  aspect, description, sourceRef: "astrostudyui/src/components/gua/DoubleMeiyiGuaSym.js", uiRef: null,
  contractRef: "acceptance/contracts/guasym.contract.json", precisionClass: "C3",
  status: "unverified", owner: "TBD", oracleCaseIds: [], evidence: [], notes: "",
});
const items = [
  item("UP_DOWN", "INPUT", "上下经卦爻值（8×8）"),
  item("GUA_YAO", "OUTPUT", "十六种爻变串（本/互/上一下一/旁通/覆卦及其反）"),
  item("HU_TRIGRAMS", "OUTPUT", "互卦两个三爻串"),
  item("DATA_GUA", "OUTPUT", "64 卦原版 JSON 数据"),
  item("DATA_MEIYI", "OUTPUT", "8 美易卦原版 JSON 数据"),
];
const inventory = { schemaVersion: 1, technique: "guasym", displayName: "八卦类象",
  oracleTarget: { product: "Horosa Web", version: "3.11.3", environment: "original DoubleMeiyiGuaSym + packaged JSON (fixture)", oraclePackId: "horosa-web-3.11.3-guasym-local-js" },
  generatedAt: new Date().toISOString(), generatedBy: "acceptance/inventory/tools/build-guasym.mjs", sourceRoots: ["astrostudyui/src/components/gua/DoubleMeiyiGuaSym.js"], items };
const contract = { contractVersion: 1, technique: "guasym", displayName: "八卦类象", status: "draft",
  generatedBy: "acceptance/inventory/tools/build-guasym.mjs",
  oracleTarget: { product: "Horosa Web", version: "3.11.3", oraclePackId: "horosa-web-3.11.3-guasym-local-js" },
  inputs: { upyao: { type: "array", precision: "C0" }, downyao: { type: "array", precision: "C0" } },
  outputs: { guaYao: { type: "object", precision: "C3" }, huTrigrams: { type: "object", precision: "C3" }, dataGua: { type: "object", precision: "C3" }, dataMeiyi: { type: "object", precision: "C3" } },
  branches: [], errors: [], sideEffects: { storage: [], network: [], files: [], random: false, aiSnapshot: false } };
fs.writeFileSync(path.join(ROOT, "acceptance/inventory/techniques/guasym.json"), JSON.stringify(inventory, null, 2) + "\n");
fs.writeFileSync(path.join(ROOT, "acceptance/contracts/guasym.contract.json"), JSON.stringify(contract, null, 2) + "\n");
console.log(`wrote guasym inventory=${items.length}`);
