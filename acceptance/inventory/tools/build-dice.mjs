#!/usr/bin/env node
/** Seed the dice (骰子占) inventory + contract. Run: node acceptance/inventory/tools/build-dice.mjs */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../..");
const item = (key, aspect, description) => ({
  id: `HB.DIVINATION.DICE.${aspect}.${key}`,
  domain: "DIVINATION", technique: "dice", subTechnique: null, tab: null, aspect, description,
  sourceRef: "astrostudyui/src/components/dice/DiceMain.js", uiRef: null,
  contractRef: "acceptance/contracts/dice.contract.json", precisionClass: "C3",
  status: "unverified", owner: "TBD", oracleCaseIds: [], evidence: [], notes: "",
});
const items = [
  item("STATE", "INPUT", "起盘状态（传统星池/时区/经纬度）"),
  item("DRAWS", "INPUT", "注入随机序列（可复现掷骰）"),
  item("CAST", "OUTPUT", "骰子三元组（行星/星座/宫位）"),
  item("OBJECT_LINES", "OUTPUT", "星体行"),
  item("ASPECT_LINES", "OUTPUT", "相位段"),
  item("SNAPSHOT", "OUTPUT", "AI 快照文本"),
  item("HELPERS", "OUTPUT", "msg/splitDegree 工具"),
];
const inventory = {
  schemaVersion: 1, technique: "dice", displayName: "骰子占",
  oracleTarget: { product: "Horosa Web", version: "3.11.3", environment: "original DiceMain.js (fixture)", oraclePackId: "horosa-web-3.11.3-dice-local-js" },
  generatedAt: new Date().toISOString(), generatedBy: "acceptance/inventory/tools/build-dice.mjs",
  sourceRoots: ["astrostudyui/src/components/dice/DiceMain.js"], items,
};
const contract = {
  contractVersion: 1, technique: "dice", displayName: "骰子占", status: "draft",
  generatedBy: "acceptance/inventory/tools/build-dice.mjs",
  oracleTarget: { product: "Horosa Web", version: "3.11.3", oraclePackId: "horosa-web-3.11.3-dice-local-js" },
  inputs: { state: { type: "object", precision: "C0" }, draws: { type: "array", precision: "C0" }, chart: { type: "object", precision: "C3" }, params: { type: "object", precision: "C3" }, result: { type: "object", precision: "C3" }, text: { type: "object", precision: "C3" } },
  outputs: { cast: { type: "object", precision: "C3" }, objectLines: { type: "array", precision: "C3" }, aspectLines: { type: "array", precision: "C3" }, snapshot: { type: "string", precision: "C3" }, helpers: { type: "any", precision: "C3" } },
  branches: [], errors: [], sideEffects: { storage: [], network: [], random: false, files: [], aiSnapshot: false },
};
fs.writeFileSync(path.join(ROOT, "acceptance/inventory/techniques/dice.json"), JSON.stringify(inventory, null, 2) + "\n");
fs.writeFileSync(path.join(ROOT, "acceptance/contracts/dice.contract.json"), JSON.stringify(contract, null, 2) + "\n");
console.log(`wrote dice inventory=${items.length}`);
