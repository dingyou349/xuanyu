#!/usr/bin/env node
/** Seed the mundane (世俗盘) inventory + contract. */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../..");
const item = (key, aspect, description) => ({
  id: `HB.DESTINY.MUNDANE.${aspect}.${key}`, domain: "DESTINY", technique: "mundane", subTechnique: null, tab: null,
  aspect, description, sourceRef: "astrostudyui/src/components/mundane", uiRef: null,
  contractRef: "acceptance/contracts/mundane.contract.json", precisionClass: "C3",
  status: "unverified", owner: "TBD", oracleCaseIds: [], evidence: [], notes: "",
});
const items = [
  item("INPUT", "INPUT", "时刻/黄经/规则集/年代参数"),
  item("INGRESS", "OUTPUT", "星座/入宫距离/入宫时长与统辖"),
  item("RULESET", "OUTPUT", "规则集配置与隐藏星体"),
  item("DESCRIBE", "OUTPUT", "入宫/天气/食相/战和/物价/区域描述"),
  item("PROGRESSIONS", "OUTPUT", "小限/法达/年龄/命主"),
  item("VEDIC", "OUTPUT", "岁差/命主/纳瓦纳亚卡/九分盘"),
  item("TABLE", "OUTPUT", "大合表/会合纪元/区域表"),
  item("HELPERS", "OUTPUT", "角度/年份/年龄工具"),
];
const inventory = { schemaVersion: 1, technique: "mundane", displayName: "世俗盘",
  oracleTarget: { product: "Horosa Web", version: "3.11.3", environment: "original mundane modules (fixture)", oraclePackId: "horosa-web-3.11.3-mundane-local-js" },
  generatedAt: new Date().toISOString(), generatedBy: "acceptance/inventory/tools/build-mundane.mjs", sourceRoots: ["astrostudyui/src/components/mundane"], items };
const contract = { contractVersion: 1, technique: "mundane", displayName: "世俗盘", status: "draft",
  generatedBy: "acceptance/inventory/tools/build-mundane.mjs",
  oracleTarget: { product: "Horosa Web", version: "3.11.3", oraclePackId: "horosa-web-3.11.3-mundane-local-js" },
  inputs: { fn: { type: "string", precision: "C0" }, args: { type: "array", precision: "C0" } },
  outputs: { value: { type: "any", precision: "C3" } },
  branches: [], errors: [], sideEffects: { storage: [], network: [], random: false, files: [], aiSnapshot: false } };
fs.writeFileSync(path.join(ROOT, "acceptance/inventory/techniques/mundane.json"), JSON.stringify(inventory, null, 2) + "\n");
fs.writeFileSync(path.join(ROOT, "acceptance/contracts/mundane.contract.json"), JSON.stringify(contract, null, 2) + "\n");
console.log(`wrote mundane inventory=${items.length}`);
