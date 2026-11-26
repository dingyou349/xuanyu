#!/usr/bin/env node
/**
 * Seed the feigong (飞宫小奇门) inventory + contract.
 *
 * Run: node acceptance/inventory/tools/build-feigong.mjs
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../..");
const SRC = "astrostudyui/src/components/feigong/core";
const item = (key, aspect, description, precision = "C3") => ({
  id: `HB.DIVINATION.FEIGONG.${aspect}.${key}`,
  domain: "DIVINATION",
  technique: "feigong",
  subTechnique: null,
  tab: null,
  aspect,
  description,
  sourceRef: `${SRC}/feigongJu.js:1`,
  uiRef: null,
  contractRef: "acceptance/contracts/feigong.contract.json",
  precisionClass: aspect === "ERROR" ? "C6" : precision,
  status: "unverified",
  owner: "TBD",
  oracleCaseIds: [],
  evidence: [],
  notes: "",
});

const items = [
  item("QI_ZHI", "INPUT", "起局气支（resolveQiZhi）"),
  item("DAY_GAN_ZHI", "INPUT", "日干支（buildJu）"),
  item("JU", "INPUT", "已起局盘（流年/流月/命宫/断法输入）"),
  item("DUAN_ARGS", "INPUT", "断法参数"),
  item("JU_OUT", "OUTPUT", "起局盘（九宫/元辰/建除/天干/八门）"),
  item("YUAN_SHEN", "OUTPUT", "十二元辰"),
  item("TIAN_XING", "OUTPUT", "建除十二神与建支"),
  item("TIAN_GAN", "OUTPUT", "天干落宫"),
  item("MEN_GONG", "OUTPUT", "八门落宫"),
  item("LIU_NIAN", "OUTPUT", "流年"),
  item("LIU_YUE", "OUTPUT", "流月"),
  item("MING_GONG", "OUTPUT", "命宫"),
  item("DUAN", "OUTPUT", "断法（五行/生克/神煞/旺相/六合六冲/门神星断/推断/主客/应期/事象/宫断）"),
  item("SNAPSHOT", "OUTPUT", "AI 快照文本"),
  item("INVALID_METHOD", "ERROR", "未知 family/method → 400 fail-closed"),
];

const inventory = {
  schemaVersion: 1,
  technique: "feigong",
  displayName: "飞宫小奇门",
  oracleTarget: {
    product: "Horosa Web",
    version: "3.11.3",
    environment: "original feigong core executed in node (source oracle)",
    oraclePackId: "horosa-web-3.11.3-feigong-local-js",
  },
  generatedAt: new Date().toISOString(),
  generatedBy: "acceptance/inventory/tools/build-feigong.mjs",
  sourceRoots: [`${SRC}/feigongConst.js`, `${SRC}/feigongJu.js`, `${SRC}/feigongDuan.js`],
  items,
};

const contract = {
  contractVersion: 1,
  technique: "feigong",
  displayName: "飞宫小奇门",
  status: "draft",
  generatedBy: "acceptance/inventory/tools/build-feigong.mjs",
  oracleTarget: { product: "Horosa Web", version: "3.11.3", oraclePackId: "horosa-web-3.11.3-feigong-local-js" },
  inputs: {
    family: { type: "enum", precision: "C0", values: ["ju", "duan", "snapshot"] },
    method: { type: "string", precision: "C0" },
    args: { type: "array", precision: "C0" },
  },
  outputs: {
    ju: { type: "object", precision: "C3" },
    yuanShen: { type: "object", precision: "C3" },
    tianXing: { type: "object", precision: "C3" },
    tianGan: { type: "object", precision: "C3" },
    menGong: { type: "object", precision: "C3" },
    liuNian: { type: "object", precision: "C3" },
    liuYue: { type: "object", precision: "C3" },
    mingGong: { type: "object", precision: "C3" },
    duan: { type: "object", precision: "C3" },
    snapshot: { type: "string", precision: "C3" },
  },
  branches: [],
  errors: [{ code: "INVALID_METHOD", when: "未知 family/method → 400 INVALID_INPUT", precision: "C6" }],
  sideEffects: { storage: [], network: [], random: false, files: [], aiSnapshot: false },
};

fs.writeFileSync(path.join(ROOT, "acceptance/inventory/techniques/feigong.json"), JSON.stringify(inventory, null, 2) + "\n");
fs.writeFileSync(path.join(ROOT, "acceptance/contracts/feigong.contract.json"), JSON.stringify(contract, null, 2) + "\n");
console.log(`wrote feigong inventory=${items.length}`);
