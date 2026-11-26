#!/usr/bin/env node
/** Seed the babylon (巴比伦) inventory + contract. Run: node acceptance/inventory/tools/build-babylon.mjs */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../..");
const item = (key, aspect, description) => ({
  id: `HB.DESTINY.BABYLON.${aspect}.${key}`,
  domain: "DESTINY", technique: "babylon", subTechnique: null, tab: null, aspect, description,
  sourceRef: "astrostudyui/src/components/babylon", uiRef: null,
  contractRef: "acceptance/contracts/babylon.contract.json", precisionClass: "C3",
  status: "unverified", owner: "TBD", oracleCaseIds: [], evidence: [], notes: "",
});
const items = [
  item("DATE", "INPUT", "儒略日/塞琉古历/出生时刻输入"),
  item("UNITS", "OUTPUT", "单位换算（性数/贝鲁/指/度/食分）"),
  item("CALENDAR", "OUTPUT", "塞琉古历/巴比伦历/儒略历换算"),
  item("MICRO", "OUTPUT", "十二分/微观黄道/历法文本"),
  item("MATH", "OUTPUT", "锯齿/梯形/行星周期序列"),
  item("HOROSCOPE", "OUTPUT", "巴比伦天宫图"),
  item("DATA", "OUTPUT", "星表/神庙/升度/界主表"),
  item("SCHOOLS", "OUTPUT", "流派/预设/判读选项"),
  item("SNAPSHOT", "OUTPUT", "AI 快照各段"),
];
const inventory = {
  schemaVersion: 1, technique: "babylon", displayName: "巴比伦占星",
  oracleTarget: { product: "Horosa Web", version: "3.11.3", environment: "original babylon modules (fixture)", oraclePackId: "horosa-web-3.11.3-babylon-local-js" },
  generatedAt: new Date().toISOString(), generatedBy: "acceptance/inventory/tools/build-babylon.mjs",
  sourceRoots: ["astrostudyui/src/components/babylon"], items,
};
const contract = {
  contractVersion: 1, technique: "babylon", displayName: "巴比伦占星", status: "draft",
  generatedBy: "acceptance/inventory/tools/build-babylon.mjs",
  oracleTarget: { product: "Horosa Web", version: "3.11.3", oraclePackId: "horosa-web-3.11.3-babylon-local-js" },
  inputs: { module: { type: "string", precision: "C0" }, fn: { type: "string", precision: "C0" }, args: { type: "array", precision: "C0" } },
  outputs: { units: { type: "any", precision: "C3" }, calendar: { type: "any", precision: "C3" }, micro: { type: "any", precision: "C3" }, math: { type: "any", precision: "C3" }, horoscope: { type: "any", precision: "C3" }, data: { type: "any", precision: "C3" }, schools: { type: "any", precision: "C3" }, snapshot: { type: "any", precision: "C3" } },
  branches: [], errors: [], sideEffects: { storage: [], network: [], random: false, files: [], aiSnapshot: false },
};
fs.writeFileSync(path.join(ROOT, "acceptance/inventory/techniques/babylon.json"), JSON.stringify(inventory, null, 2) + "\n");
fs.writeFileSync(path.join(ROOT, "acceptance/contracts/babylon.contract.json"), JSON.stringify(contract, null, 2) + "\n");
console.log(`wrote babylon inventory=${items.length}`);
