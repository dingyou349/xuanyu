#!/usr/bin/env node
/**
 * Seed the relative-extra (合盘未尽四法) inventory + contract.
 *
 * Run: node acceptance/inventory/tools/build-relative-extra.mjs
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../..");
const item = (key, aspect, description, notes = "", precision = "C3") => ({
  id: `HB.DESTINY.RELATIVE_EXTRA.${aspect}.${key}`,
  domain: "DESTINY",
  technique: "relative-extra",
  subTechnique: null,
  tab: null,
  aspect,
  description,
  sourceRef: "astropy/astrostudy/modern/chartcomp.py; astropy/astrostudy/modern/chartmarks.py; utils/uranianDial.js",
  uiRef: null,
  contractRef: "acceptance/contracts/relative-extra.contract.json",
  precisionClass: aspect === "ERROR" ? "C6" : precision,
  status: "unverified",
  owner: "TBD",
  oracleCaseIds: [],
  evidence: [],
  notes,
});

const items = [
  item("PAIR", "INPUT", "双盘出生数据（内外盘）"),
  item("DAVISON", "OUTPUT", "影响盘（对方星位搬入本盘）与组合盘"),
  item("MIDPOINT", "OUTPUT", "时空中点（时间/空间短弧中点）"),
  item("MARKS", "OUTPUT", "马克斯盘（双盘各自与中点盘再取中点）"),
  item("SCORING", "OUTPUT", "关系量化评分"),
  item("MIDPOINTS", "OUTPUT", "中点表与映点/反映点/中点接触"),
  item("CONTACTS", "OUTPUT", "映点/反映点/中点接触逐例"),
  item("DIAL", "OUTPUT", "行星图/中点树/合盘接触/太阳弧等 22 个 uranianDial 函数"),
  item("VARIANT.DAVISON", "BRANCH", "影响盘", "option=variant; value=davison"),
  item("VARIANT.MIDPOINT", "BRANCH", "时空中点", "option=variant; value=midpoint"),
  item("VARIANT.MARKS", "BRANCH", "马克斯盘", "option=variant; value=marks"),
  item("VARIANT.SCORING", "BRANCH", "关系量化", "option=variant; value=scoring"),
];

const inventory = {
  schemaVersion: 1,
  technique: "relative-extra",
  displayName: "合盘未尽四法",
  oracleTarget: {
    product: "Horosa Web",
    version: "3.11.3",
    environment: "original Python relative modules + original uranianDial.js executed unmodified (fixture)",
    oraclePackId: "horosa-web-3.11.3-relative-extra-local-js",
  },
  generatedAt: new Date().toISOString(),
  generatedBy: "acceptance/inventory/tools/build-relative-extra.mjs",
  sourceRoots: ["astropy/astrostudy/modern/chartcomp.py", "astropy/astrostudy/modern/chartmarks.py", "astrostudyui/src/utils/uranianDial.js"],
  items,
};

const contract = {
  contractVersion: 1,
  technique: "relative-extra",
  displayName: "合盘未尽四法",
  status: "draft",
  generatedBy: "acceptance/inventory/tools/build-relative-extra.mjs",
  oracleTarget: { product: "Horosa Web", version: "3.11.3", oraclePackId: "horosa-web-3.11.3-relative-extra-local-js" },
  inputs: {
    inner: { type: "object", precision: "C3" },
    outer: { type: "object", precision: "C3" },
    comp: { type: "object", precision: "C3" },
    variant: { type: "enum", precision: "C0", values: ["davison", "midpoint", "marks", "scoring"] },
  },
  outputs: {
    davison: { type: "object", precision: "C3" },
    midpoint: { type: "object", precision: "C3" },
    marks: { type: "object", precision: "C3" },
    scoring: { type: "object", precision: "C3" },
    midpoints: { type: "array", precision: "C3" },
    contacts: { type: "array", precision: "C3" },
    dial: { type: "any", precision: "C3" },
  },
  branches: [{ id: "BR.RELATIVE_EXTRA.VARIANT", option: "variant", values: ["davison", "midpoint", "marks", "scoring"], precision: "C0" }],
  errors: [],
  sideEffects: { storage: [], network: [], random: false, files: [], aiSnapshot: false },
};

fs.writeFileSync(path.join(ROOT, "acceptance/inventory/techniques/relative-extra.json"), JSON.stringify(inventory, null, 2) + "\n");
fs.writeFileSync(path.join(ROOT, "acceptance/contracts/relative-extra.contract.json"), JSON.stringify(contract, null, 2) + "\n");
console.log(`wrote relative-extra inventory=${items.length}`);
