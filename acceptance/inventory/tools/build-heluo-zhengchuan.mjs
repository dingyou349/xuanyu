#!/usr/bin/env node
/**
 * Seed heluo (河洛理数) and zhengchuan (正传大定) inventories + contracts.
 *
 * Run: node acceptance/inventory/tools/build-heluo-zhengchuan.mjs
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../..");
const mk = (technique, displayName, sourceRef, items) => ({
  schemaVersion: 1,
  technique,
  displayName,
  oracleTarget: {
    product: "Horosa Web",
    version: "3.11.3",
    environment: "original Python/JS shusuan sources executed unmodified (fixtures) vs Rust native",
    oraclePackId: "horosa-web-3.11.3-shusuan-heluo-zhengchuan-local-js",
  },
  generatedAt: new Date().toISOString(),
  generatedBy: "acceptance/inventory/tools/build-heluo-zhengchuan.mjs",
  sourceRoots: sourceRef,
  items: items.map(([key, aspect, description, notes = ""]) => ({
    id: `HB.DESTINY.${technique.toUpperCase()}.${aspect}.${key}`,
    domain: "DESTINY",
    technique,
    subTechnique: null,
    tab: null,
    aspect,
    description,
    sourceRef: sourceRef[0],
    uiRef: null,
    contractRef: `acceptance/contracts/${technique}.contract.json`,
    precisionClass: aspect === "ERROR" ? "C6" : "C3",
    status: "unverified",
    owner: "TBD",
    oracleCaseIds: [],
    evidence: [],
    notes,
  })),
});

const heluoItems = [
  ["BIRTH", "INPUT", "出生时刻/时区/经纬度/性别/日界"],
  ["OPTS", "INPUT", "子数/寄宫/至尊/乾坤/流年流月选项"],
  ["PERIOD", "INPUT", "运限选择（段/年/月/日）"],
  ["FOUR_PILLARS", "OUTPUT", "四柱"],
  ["READING", "OUTPUT", "天地数/先后天卦/元堂"],
  ["DAYUN", "OUTPUT", "大运"],
  ["SELECTED", "OUTPUT", "所选运限"],
  ["JUDGEMENT", "OUTPUT", "断法"],
  ["TEXTS", "OUTPUT", "条文"],
  ["SOLAR_TERM", "OUTPUT", "节气"],
  ["ANALYSIS_STATUS", "OUTPUT", "完整性状态"],
];

const zcItems = [
  ["OPERATION", "INPUT", "运算类型"],
  ["GZ", "INPUT", "干支/输入"],
  ["VALUE", "OUTPUT", "策数/干支/纳音/本命"],
  ["OP.CE", "BRANCH", "策数", "option=operation; value=ce"],
  ["OP.PAIR", "BRANCH", "双干支配卦", "option=operation; value=pair"],
  ["OP.YEAR", "BRANCH", "年柱", "option=operation; value=year"],
  ["OP.MONTH", "BRANCH", "月柱", "option=operation; value=month"],
  ["OP.HOUR", "BRANCH", "时柱", "option=operation; value=hour"],
  ["OP.MONTH_GZ", "BRANCH", "月干支", "option=operation; value=monthGz"],
  ["OP.HOUR_GZ", "BRANCH", "时干支", "option=operation; value=hourGz"],
  ["INVALID_OPERATION", "ERROR", "未知 operation → 400 fail-closed"],
];

const heluoContract = {
  contractVersion: 1,
  technique: "heluo",
  displayName: "河洛理数",
  status: "draft",
  generatedBy: "acceptance/inventory/tools/build-heluo-zhengchuan.mjs",
  oracleTarget: { product: "Horosa Web", version: "3.11.3", oraclePackId: "horosa-web-3.11.3-shusuan-heluo-zhengchuan-local-js" },
  inputs: {
    date: { type: "string", precision: "C0" },
    time: { type: "string", precision: "C0" },
    zone: { type: "string", precision: "C0" },
    lon: { type: "string", precision: "C1" },
    lat: { type: "string", precision: "C1" },
    timeAlg: { type: "integer", precision: "C0" },
    gender: { type: "integer", precision: "C0" },
    after23NewDay: { type: "integer", precision: "C0" },
    lateZiHourUseNextDay: { type: "integer", precision: "C0" },
    opts: { type: "object", precision: "C0" },
    period: { type: "object", precision: "C0" },
  },
  outputs: {
    fourPillars: { type: "object", precision: "C3" },
    reading: { type: "object", precision: "C3" },
    daYun: { type: "object", precision: "C3" },
    selected: { type: "object", precision: "C3" },
    judgement: { type: "object", precision: "C3" },
    texts: { type: "object", precision: "C3" },
    solarTerm: { type: "object", precision: "C3" },
    analysisStatus: { type: "object", precision: "C3" },
  },
  branches: [],
  errors: [],
  sideEffects: { storage: [], network: [], random: false, files: [], aiSnapshot: false },
};

const zcContract = {
  contractVersion: 1,
  technique: "zhengchuan",
  displayName: "正传大定神数",
  status: "draft",
  generatedBy: "acceptance/inventory/tools/build-heluo-zhengchuan.mjs",
  oracleTarget: { product: "Horosa Web", version: "3.11.3", oraclePackId: "horosa-web-3.11.3-shusuan-heluo-zhengchuan-local-js" },
  inputs: {
    operation: { type: "enum", precision: "C0", values: ["ce", "pair", "year", "month", "hour", "monthGz", "hourGz"] },
    gz: { type: "string", precision: "C0" },
  },
  outputs: {
    ce: { type: "integer", precision: "C0" },
    gan: { type: "integer", precision: "C0" },
    zhi: { type: "integer", precision: "C0" },
    nayin: { type: "string", precision: "C3" },
    ben: { type: "integer", precision: "C0" },
  },
  branches: [{ id: "BR.ZHENGCHUAN.OPERATION", option: "operation", values: ["ce", "pair", "year", "month", "hour", "monthGz", "hourGz"], precision: "C0" }],
  errors: [{ code: "INVALID_OPERATION", when: "未知 operation → 400 INVALID_INPUT", precision: "C6" }],
  sideEffects: { storage: [], network: [], random: false, files: [], aiSnapshot: false },
};

fs.writeFileSync(path.join(ROOT, "acceptance/inventory/techniques/heluo.json"), JSON.stringify(mk("heluo", "河洛理数", ["astropy/astrostudy/shusuan/heluo.py"], heluoItems), null, 2) + "\n");
fs.writeFileSync(path.join(ROOT, "acceptance/inventory/techniques/zhengchuan.json"), JSON.stringify(mk("zhengchuan", "正传大定神数", ["astropy/astrostudy/shusuan/zhengchuan.py"], zcItems), null, 2) + "\n");
fs.writeFileSync(path.join(ROOT, "acceptance/contracts/heluo.contract.json"), JSON.stringify(heluoContract, null, 2) + "\n");
fs.writeFileSync(path.join(ROOT, "acceptance/contracts/zhengchuan.contract.json"), JSON.stringify(zcContract, null, 2) + "\n");
console.log(`wrote heluo=${heluoItems.length} zhengchuan=${zcItems.length}`);
