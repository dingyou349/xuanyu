#!/usr/bin/env node
/**
 * Seed the xiaochengtu (小成图) inventory + draft contract.
 *
 * Run: node acceptance/inventory/tools/build-xiaochengtu.mjs
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../..");
const SRC = "astrostudyui/src/components/xiaochengtu/core";

const item = (key, aspect, description, notes = "", precision = "C3") => ({
  id: `HB.DIVINATION.XIAOCHENGTU.${aspect}.${key}`,
  domain: "DIVINATION",
  technique: "xiaochengtu",
  subTechnique: null,
  tab: null,
  aspect,
  description,
  sourceRef: `${SRC}/xiaochengtuQiGua.js:1`,
  uiRef: null,
  contractRef: "acceptance/contracts/xiaochengtu.contract.json",
  precisionClass: aspect === "ERROR" ? "C6" : precision,
  status: "unverified",
  owner: "TBD",
  oracleCaseIds: [],
  evidence: [],
  notes,
});

const items = [
  item("QI_GUA_MANUAL", "INPUT", "手动起卦（上下卦 + 动爻）"),
  item("QI_GUA_NUMBER", "INPUT", "数字起卦（两数配卦）"),
  item("QI_GUA_STOCK", "INPUT", "开盘/收盘价起卦"),
  item("SEED", "INPUT", "大衍/摇钱起卦种子"),
  item("PAN", "OUTPUT", "九宫天地盘布局"),
  item("ZHENG_TUI", "OUTPUT", "正推（含断语文本）"),
  item("PANG_TUI", "OUTPUT", "旁推/数占/推道"),
  item("SUGGEST_GONG", "OUTPUT", "问事荐宫"),
  item("QIGUA_SHU.TIANDI", "BRANCH", "先天/天地数起卦：天地数", "option=qiguaShu; value=tiandi", "C0"),
  item("QIGUA_SHU.XIANTIAN", "BRANCH", "先天/天地数起卦：先天数", "option=qiguaShu; value=xiantian", "C0"),
  item("DONG_YAO.SINGLE", "BRANCH", "单个动爻", "option=dongYaos; value=single", "C0"),
  item("DONG_YAO.MULTI", "BRANCH", "多个动爻", "option=dongYaos; value=multi", "C0"),
  item("INVALID_QIGUA", "ERROR", "非法上下卦/数字 → null"),
];

const inventory = {
  schemaVersion: 1,
  technique: "xiaochengtu",
  displayName: "小成图",
  oracleTarget: {
    product: "Horosa Web",
    version: "3.11.3",
    environment: "astrostudyui/src/components/xiaochengtu/core (esbuild bundle)",
    oraclePackId: "horosa-web-3.11.3-xiaochengtu-local-js",
  },
  generatedAt: new Date().toISOString(),
  generatedBy: "acceptance/inventory/tools/build-xiaochengtu.mjs",
  sourceRoots: [`${SRC}/xiaochengtuConst.js`, `${SRC}/xiaochengtuQiGua.js`, `${SRC}/xiaochengtuPan.js`],
  items,
};

const contract = {
  contractVersion: 1,
  technique: "xiaochengtu",
  displayName: "小成图",
  status: "draft",
  generatedBy: "acceptance/inventory/tools/build-xiaochengtu.mjs",
  oracleTarget: { product: "Horosa Web", version: "3.11.3", oraclePackId: "horosa-web-3.11.3-xiaochengtu-local-js" },
  inputs: {
    qi: { type: "object", precision: "C0" },
    upNum: { type: "integer", precision: "C0" },
    loNum: { type: "integer", precision: "C0" },
    open: { type: "number", precision: "C2" },
    close: { type: "number", precision: "C2" },
    seed: { type: "integer", precision: "C0" },
    g0: { type: "integer", precision: "C0" },
    askEvent: { type: "string", precision: "C3" },
  },
  outputs: {
    qi: { type: "object", precision: "C3" },
    pan: { type: "object", precision: "C3" },
    zhengTui: { type: "object", precision: "C3" },
    pangTui: { type: "object", precision: "C3" },
    suggestGong: { type: "string", precision: "C3" },
  },
  branches: [
    { id: "BR.XIAOCHENGTU.QIGUA_SHU", option: "qiguaShu", values: ["tiandi", "xiantian"], precision: "C0" },
    { id: "BR.XIAOCHENGTU.DONG_YAO", option: "dongYaos", values: ["single", "multi"], precision: "C0" },
  ],
  errors: [{ code: "INVALID_QIGUA", when: "上下卦名非法/数字超出范围 → null", precision: "C6" }],
  sideEffects: { storage: [], network: [], random: false, files: [], aiSnapshot: false },
};

fs.writeFileSync(path.join(ROOT, "acceptance/inventory/techniques/xiaochengtu.json"), JSON.stringify(inventory, null, 2) + "\n");
fs.writeFileSync(path.join(ROOT, "acceptance/contracts/xiaochengtu.contract.json"), JSON.stringify(contract, null, 2) + "\n");
console.log(`wrote xiaochengtu inventory=${items.length}`);
