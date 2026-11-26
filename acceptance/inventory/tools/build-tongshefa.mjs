#!/usr/bin/env node
/**
 * Seed the tongshefa (统摄法) inventory + draft contract.
 *
 * Run: node acceptance/inventory/tools/build-tongshefa.mjs
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../..");
const SRC = "astrostudyui/src/components/tongshefa/TongSheFaMain.js";
const item = (key, aspect, description, notes = "", precision = "C3") => ({
  id: `HB.DIVINATION.TONGSHEFA.${aspect}.${key}`,
  domain: "DIVINATION",
  technique: "tongshefa",
  subTechnique: null,
  tab: null,
  aspect,
  description,
  sourceRef: `${SRC}:26-1086`,
  uiRef: null,
  contractRef: "acceptance/contracts/tongshefa.contract.json",
  precisionClass: aspect === "ERROR" ? "C6" : precision,
  status: "unverified",
  owner: "TBD",
  oracleCaseIds: [],
  evidence: [],
  notes,
});

const items = [
  item("TAIYIN", "INPUT", "太阴·本体 八卦"),
  item("TAIYANG", "INPUT", "太阳·方法 八卦"),
  item("SHAOYANG", "INPUT", "少阳·认识 八卦"),
  item("SHAOYIN", "INPUT", "少阴·宇宙 八卦"),
  item("DEFAULT_FALLBACK", "BRANCH", "非法/缺键回落默认起局", "option=selection; value=default-fallback", "C0"),
  item("MODEL", "OUTPUT", "统摄盘 model（本卦/互潜/错亲/世应/五行/五友/大局）"),
  item("SNAPSHOT", "OUTPUT", "推演快照文本"),
  item("SHI_YING", "OUTPUT", "世应段"),
  item("WU_XING", "OUTPUT", "五行关系段"),
];

const inventory = {
  schemaVersion: 1,
  technique: "tongshefa",
  displayName: "统摄法",
  oracleTarget: {
    product: "Horosa Web",
    version: "3.11.3",
    environment: "astrostudyui/src/components/tongshefa/TongSheFaMain.js:26-1086 (executed original block)",
    oraclePackId: "horosa-web-3.11.3-tongshefa-local-js",
  },
  generatedAt: new Date().toISOString(),
  generatedBy: "acceptance/inventory/tools/build-tongshefa.mjs",
  sourceRoots: [SRC, "scripts/generate-tongshefa-original-source-oracle.cjs"],
  items,
};

const contract = {
  contractVersion: 1,
  technique: "tongshefa",
  displayName: "统摄法",
  status: "draft",
  generatedBy: "acceptance/inventory/tools/build-tongshefa.mjs",
  oracleTarget: { product: "Horosa Web", version: "3.11.3", oraclePackId: "horosa-web-3.11.3-tongshefa-local-js" },
  inputs: {
    selection: {
      type: "object",
      precision: "C0",
      fields: {
        taiyin: { type: "enum", precision: "C0", values: ["乾", "兑", "离", "震", "巽", "坎", "艮", "坤"] },
        taiyang: { type: "enum", precision: "C0", values: ["乾", "兑", "离", "震", "巽", "坎", "艮", "坤"] },
        shaoyang: { type: "enum", precision: "C0", values: ["乾", "兑", "离", "震", "巽", "坎", "艮", "坤"] },
        shaoyin: { type: "enum", precision: "C0", values: ["乾", "兑", "离", "震", "巽", "坎", "艮", "坤"] },
      },
    },
  },
  outputs: {
    model: { type: "object", precision: "C3" },
    snapshot: { type: "string", precision: "C3" },
    shiYing: { type: "array", precision: "C3" },
    wuXing: { type: "array", precision: "C3" },
  },
  branches: [{ id: "BR.TONGSHEFA.SELECTION", option: "selection", values: ["default-fallback"], precision: "C0" }],
  errors: [],
  sideEffects: { storage: [], network: [], random: false, files: [], aiSnapshot: false },
};

fs.writeFileSync(path.join(ROOT, "acceptance/inventory/techniques/tongshefa.json"), JSON.stringify(inventory, null, 2) + "\n");
fs.writeFileSync(path.join(ROOT, "acceptance/contracts/tongshefa.contract.json"), JSON.stringify(contract, null, 2) + "\n");
console.log(`wrote tongshefa inventory=${items.length}`);
