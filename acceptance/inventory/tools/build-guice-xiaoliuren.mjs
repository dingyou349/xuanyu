#!/usr/bin/env node
/**
 * Seed the guice (皇极轨策) and xiaoliuren (小六壬) inventories + contracts.
 *
 * Run: node acceptance/inventory/tools/build-guice-xiaoliuren.mjs
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../..");

function mk(technique, displayName, sourceRef, items) {
  return {
    schemaVersion: 1,
    technique,
    displayName,
    oracleTarget: {
      product: "Horosa Web",
      version: "3.11.3",
      environment: "original JS core executed in node (guice/xiaoliuren source oracle)",
      oraclePackId: "horosa-web-3.11.3-guice-xiaoliuren-local-js",
    },
    generatedAt: new Date().toISOString(),
    generatedBy: "acceptance/inventory/tools/build-guice-xiaoliuren.mjs",
    sourceRoots: sourceRef,
    items: items.map(([key, aspect, description, notes = ""]) => ({
      id: `HB.DIVINATION.${technique.toUpperCase()}.${aspect}.${key}`,
      domain: "DIVINATION",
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
  };
}

const guiceItems = [
  ["YEAR", "INPUT", "公历年（值年卦/历史）"],
  ["MONTH_ZHI", "INPUT", "月支（十二辟卦）"],
  ["LUNAR_YEAR", "OUTPUT", "值年卦（含华甲起点/世卦）"],
  ["ZHI_NIAN_TABLE", "OUTPUT", "六十年值年卦表"],
  ["BI_GUA", "OUTPUT", "月支十二辟卦"],
  ["LISHI", "OUTPUT", "历史层积（值年/辟卦/层积/元会运世）"],
  ["YUAN_HUI_YUN_SHI", "OUTPUT", "元会运世表"],
  ["METHOD.ZHI_NIAN_GUA", "BRANCH", "值年卦", "option=method; value=zhiNianGua"],
  ["METHOD.ZHI_NIAN_TABLE", "BRANCH", "值年表", "option=method; value=zhiNianTable"],
  ["METHOD.BI_GUA_OF", "BRANCH", "辟卦查询", "option=method; value=biGuaOf"],
  ["METHOD.LISHI", "BRANCH", "历史层积", "option=method; value=lishi"],
  ["INVALID_METHOD", "ERROR", "未知 method → 400 fail-closed"],
];

const xiaoliurenItems = [
  ["NUMS", "INPUT", "三数（m/d/h）"],
  ["SCHOOL", "INPUT", "流派（main 六宫 / dao 九宫）"],
  ["CHUAN", "INPUT", "三传（analyze/teLi 输入）"],
  ["SAN_CHUAN", "OUTPUT", "三传起课"],
  ["ANALYSIS", "OUTPUT", "三阶段/生克/特例判读"],
  ["TE_LI", "OUTPUT", "特例侦测"],
  ["QI_KE", "OUTPUT", "起课 + 判读合链"],
  ["SCHOOL.MAIN", "BRANCH", "主流六宫", "option=school; value=main"],
  ["SCHOOL.DAO", "BRANCH", "道门九宫", "option=school; value=dao"],
  ["INVALID_NUMS", "ERROR", "非法三数 → null"],
];

const guiceContract = {
  contractVersion: 1,
  technique: "guice",
  displayName: "皇极轨策",
  status: "draft",
  generatedBy: "acceptance/inventory/tools/build-guice-xiaoliuren.mjs",
  oracleTarget: { product: "Horosa Web", version: "3.11.3", oraclePackId: "horosa-web-3.11.3-guice-xiaoliuren-local-js" },
  inputs: {
    year: { type: "integer", precision: "C0" },
    monthZhi: { type: "string", precision: "C0" },
    method: { type: "enum", precision: "C0", values: ["zhiNianGua", "zhiNianTable", "biGuaOf", "biGuaTable", "yuanHuiYunShi", "lishi"] },
    args: { type: "array", precision: "C0" },
  },
  outputs: {
    zhiNian: { type: "object", precision: "C3" },
    zhiNianTable: { type: "array", precision: "C3" },
    biGua: { type: "object", precision: "C3" },
    lishi: { type: "object", precision: "C3" },
    yuanHuiYunShi: { type: "array", precision: "C3" },
  },
  branches: [
    { id: "BR.GUICE.METHOD", option: "method", values: ["zhiNianGua", "zhiNianTable", "biGuaOf", "lishi"], precision: "C0" },
  ],
  errors: [{ code: "INVALID_METHOD", when: "未知 method → 400 INVALID_INPUT", precision: "C6" }],
  sideEffects: { storage: [], network: [], random: false, files: [], aiSnapshot: false },
};

const xlrContract = {
  contractVersion: 1,
  technique: "xiaoliuren",
  displayName: "小六壬",
  status: "draft",
  generatedBy: "acceptance/inventory/tools/build-guice-xiaoliuren.mjs",
  oracleTarget: { product: "Horosa Web", version: "3.11.3", oraclePackId: "horosa-web-3.11.3-guice-xiaoliuren-local-js" },
  inputs: {
    m: { type: "integer", precision: "C0" },
    d: { type: "integer", precision: "C0" },
    h: { type: "integer", precision: "C0" },
    school: { type: "enum", precision: "C0", values: ["main", "dao"] },
    chuan: { type: "array", precision: "C3" },
  },
  outputs: {
    sanChuan: { type: "object", precision: "C3" },
    analysis: { type: "object", precision: "C3" },
    teLi: { type: "array", precision: "C3" },
    qiKe: { type: "object", precision: "C3" },
  },
  branches: [{ id: "BR.XIAOLIUREN.SCHOOL", option: "school", values: ["main", "dao"], precision: "C0" }],
  errors: [{ code: "INVALID_NUMS", when: "三数任一 < 1 → null", precision: "C6" }],
  sideEffects: { storage: [], network: [], random: false, files: [], aiSnapshot: false },
};

fs.writeFileSync(path.join(ROOT, "acceptance/inventory/techniques/guice.json"), JSON.stringify(mk("guice", "皇极轨策", ["astrostudyui/src/components/guice/core"], guiceItems), null, 2) + "\n");
fs.writeFileSync(path.join(ROOT, "acceptance/inventory/techniques/xiaoliuren.json"), JSON.stringify(mk("xiaoliuren", "小六壬", ["astrostudyui/src/components/xiaoliuren/core"], xiaoliurenItems), null, 2) + "\n");
fs.writeFileSync(path.join(ROOT, "acceptance/contracts/guice.contract.json"), JSON.stringify(guiceContract, null, 2) + "\n");
fs.writeFileSync(path.join(ROOT, "acceptance/contracts/xiaoliuren.contract.json"), JSON.stringify(xlrContract, null, 2) + "\n");
console.log(`wrote guice=${guiceItems.length} xiaoliuren=${xiaoliurenItems.length}`);
