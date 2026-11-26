#!/usr/bin/env node
/** Seed the fenzhi (分至 / 24 solar terms + seasonal charts) inventory + contract. */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../..");
const SOURCE = "astropy/astrostudy/jieqi/YearJieQi.py";
const UI = "astrostudyui/src/components/jieqi/JieQiChartsMain.js";
const item = (key, aspect, description, precision = "C3") => ({
  id: `HB.DESTINY.FENZHI.${aspect}.${key}`, domain: "DESTINY", technique: "fenzhi", subTechnique: null, tab: null,
  aspect, description, sourceRef: SOURCE, uiRef: UI,
  contractRef: "acceptance/contracts/fenzhi.contract.json", precisionClass: precision,
  status: "unverified", owner: "TBD", oracleCaseIds: [], evidence: [], notes: "",
});
const items = [
  item("YEAR_ZONE", "INPUT", "年份（1800–2399）与时区偏移", "C0"),
  item("LATITUDE", "INPUT", "纬度（决定南半球节气名对冲与季节盘宫位）", "C0"),
  item("TERMS24", "OUTPUT", "二十四节气名与交节时刻（UTC+8）"),
  item("SOUTH_TERMS", "OUTPUT", "南半球节气名（SouthEarthJieQi 对冲）"),
  item("SEASON_CHART", "OUTPUT", "交节时刻的完整本命盘星曜/轴点（原版 /chart 口径）"),
  item("SEASON_HOUSES", "OUTPUT", "交节时刻的十二宫宫头（按 hsys）"),
  item("SEASON_ASPECTS", "OUTPUT", "交节时刻的相位（Exact/Applicative/Separative/Obvious）"),
  item("INVALID_YEAR", "ERROR", "年份越界或非数字返回 INVALID_INPUT", "C6"),
  item("INVALID_ZONE", "ERROR", "时区越界返回 INVALID_INPUT", "C6"),
  item("INVALID_TERM", "ERROR", "非二十四节气名返回 INVALID_INPUT", "C6"),
  item("INVALID_LATITUDE", "ERROR", "纬度越界返回 INVALID_INPUT", "C6"),
];
const inventory = { schemaVersion: 1, technique: "fenzhi", displayName: "分至",
  oracleTarget: { product: "Horosa Windows", version: "3.11.3", environment: "pinned 90269b7e core: Python /jieqi/year + signed Java /chart", oraclePackId: "horosa-win-3.11.3-snapshot-90269b7e" },
  generatedAt: new Date().toISOString(), generatedBy: "acceptance/inventory/tools/build-fenzhi.mjs", sourceRoots: [SOURCE, UI, "astropy/astrostudy/jieqi/jieqiconst.py"], items };
const contract = { contractVersion: 1, technique: "fenzhi", displayName: "分至", status: "draft",
  generatedBy: "acceptance/inventory/tools/build-fenzhi.mjs",
  oracleTarget: { product: "Horosa Windows", version: "3.11.3", oraclePackId: "horosa-win-3.11.3-snapshot-90269b7e" },
  inputs: {
    year: { type: "number", precision: "C0" }, zone: { type: "string", precision: "C0" },
    latitude: { type: "number", precision: "C0" }, longitude: { type: "number", precision: "C0" },
    term: { type: "string", precision: "C0" }, hsys: { type: "string", precision: "C0" },
    zodiacal: { type: "string", precision: "C0" },
  },
  outputs: {
    terms: { type: "array", precision: "C3" }, southTerms: { type: "array", precision: "C3" },
    chart: { type: "object", precision: "C3" }, houses: { type: "array", precision: "C3" },
    aspects: { type: "object", precision: "C3" }, sourceJD: { type: "number", precision: "C2" },
  },
  branches: [],
  errors: [
    { code: "INVALID_YEAR", when: "年份越界（<1800 或 >2399）或无法解析", precision: "C6" },
    { code: "INVALID_ZONE", when: "时区偏移越界（超过 ±14:00）", precision: "C6" },
    { code: "INVALID_TERM", when: "term 不是二十四节气名", precision: "C6" },
    { code: "INVALID_LATITUDE", when: "纬度越界（超过 ±89/±90）", precision: "C6" },
  ],
  sideEffects: { storage: [], network: [], files: [], random: false, aiSnapshot: false } };
fs.writeFileSync(path.join(ROOT, "acceptance/inventory/techniques/fenzhi.json"), JSON.stringify(inventory, null, 2) + "\n");
fs.writeFileSync(path.join(ROOT, "acceptance/contracts/fenzhi.contract.json"), JSON.stringify(contract, null, 2) + "\n");
console.log(`wrote fenzhi inventory=${items.length}`);
