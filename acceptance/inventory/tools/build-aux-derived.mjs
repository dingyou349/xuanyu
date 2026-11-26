#!/usr/bin/env node
/** Seed the aux-derived (十三分/十二分) inventory + contract. */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../..");
const item = (key, aspect, description) => ({
  id: `HB.DESTINY.AUX_DERIVED.${aspect}.${key}`,
  domain: "DESTINY", technique: "aux-derived", subTechnique: null, tab: null, aspect, description,
  sourceRef: "astropy/astrostudy/thirteenthchart.py", uiRef: null,
  contractRef: "acceptance/contracts/aux-derived.contract.json",
  precisionClass: aspect === "ERROR" ? "C6" : "C3",
  status: "unverified", owner: "TBD", oracleCaseIds: [], evidence: [], notes: "",
});
const items = [
  item("CHART", "INPUT", "本命盘对象/阿拉伯点/四轴"),
  item("THIRTEENTH", "OUTPUT", "十三分盘（thirteenth）"),
  item("DODECATEMORIA", "OUTPUT", "十二分盘（dodecatemoria）"),
  item("METHOD.THIRTEENTH", "BRANCH", "十三分法"), item("METHOD.DODECATEMORIA", "BRANCH", "十二分法"),
  item("INVALID_METHOD", "ERROR", "未知 method → 400"),
];
const inventory = {
  schemaVersion: 1, technique: "aux-derived", displayName: "辅盘派生盘（十三分/十二分）",
  oracleTarget: { product: "Horosa Web", version: "3.11.3", environment: "original Python thirteenthchart.py (fixture) vs Rust", oraclePackId: "horosa-web-3.11.3-aux-derived-local-js" },
  generatedAt: new Date().toISOString(), generatedBy: "acceptance/inventory/tools/build-aux-derived.mjs",
  sourceRoots: ["astropy/astrostudy/thirteenthchart.py"], items,
};
const contract = {
  contractVersion: 1, technique: "aux-derived", displayName: "辅盘派生盘（十三分/十二分）", status: "draft",
  generatedBy: "acceptance/inventory/tools/build-aux-derived.mjs",
  oracleTarget: { product: "Horosa Web", version: "3.11.3", oraclePackId: "horosa-web-3.11.3-aux-derived-local-js" },
  inputs: { method: { type: "enum", precision: "C0", values: ["thirteenth", "dodecatemoria"] }, objects: { type: "array", precision: "C3" }, pars: { type: "array", precision: "C3" }, angles: { type: "array", precision: "C3" } },
  outputs: { objects: { type: "array", precision: "C3" }, pars: { type: "array", precision: "C3" }, angles: { type: "array", precision: "C3" }, houses: { type: "array", precision: "C3" } },
  branches: [{ id: "BR.AUX_DERIVED.METHOD", option: "method", values: ["thirteenth", "dodecatemoria"], precision: "C0" }],
  errors: [{ code: "INVALID_METHOD", when: "未知 method → 400 INVALID_INPUT", precision: "C6" }],
  sideEffects: { storage: [], network: [], random: false, files: [], aiSnapshot: false },
};
fs.writeFileSync(path.join(ROOT, "acceptance/inventory/techniques/aux-derived.json"), JSON.stringify(inventory, null, 2) + "\n");
fs.writeFileSync(path.join(ROOT, "acceptance/contracts/aux-derived.contract.json"), JSON.stringify(contract, null, 2) + "\n");
console.log(`wrote aux-derived inventory=${items.length}`);
