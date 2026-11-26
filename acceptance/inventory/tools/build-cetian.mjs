#!/usr/bin/env node
/**
 * Seed the cetian (策天飞星) inventory + contract.
 *
 * Run: node acceptance/inventory/tools/build-cetian.mjs
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../..");
const SRC = "astropy/astrostudy/cetian_ziwei.py";
const item = (key, aspect, description, notes = "", precision = "C3") => ({
  id: `HB.DESTINY.CETIAN.${aspect}.${key}`,
  domain: "DESTINY",
  technique: "cetian",
  subTechnique: null,
  tab: null,
  aspect,
  description,
  sourceRef: SRC,
  uiRef: null,
  contractRef: "acceptance/contracts/cetian.contract.json",
  precisionClass: aspect === "ERROR" ? "C6" : precision,
  status: "unverified",
  owner: "TBD",
  oracleCaseIds: [],
  evidence: [],
  notes,
});

const items = [
  item("LUNAR_DATE", "INPUT", "农历年月日/闰月/时支/性别"),
  item("SOLAR_DATE", "INPUT", "公历年月日时分/时区/经纬度"),
  item("METHOD", "INPUT", "盘法（book/kentang）"),
  item("OPTIONS", "INPUT", "星序/身宫/大限/亮度流派"),
  item("LUNAR_CORE", "OUTPUT", "农历输入核心（年干支/命身宫/五行局/紫微）"),
  item("CHART", "OUTPUT", "完整策天盘（十二宫/主辅星/四化/三合/飞星/大限）"),
  item("MING_GONG", "OUTPUT", "命宫"),
  item("SHEN_GONG", "OUTPUT", "身宫"),
  item("STARS", "OUTPUT", "主星/辅星落宫与亮度"),
  item("SIHUA", "OUTPUT", "四化"),
  item("NATAL_CORE", "OUTPUT", "十六种原版安星/飞化函数"),
  item("YIYU", "OUTPUT", "移语十一法（杂曜/流年/神煞/会照/运限/变爻/断诀/阴阳宫/纳音/形格/入元）"),
  item("METHOD.BOOK", "BRANCH", "book 盘法", "option=method; value=book"),
  item("METHOD.KENTANG", "BRANCH", "kentang 盘法", "option=method; value=kentang"),
  item("INVALID_METHOD", "ERROR", "缺 method → 400 fail-closed"),
];

const inventory = {
  schemaVersion: 1,
  technique: "cetian",
  displayName: "策天飞星",
  oracleTarget: {
    product: "Horosa Web",
    version: "3.11.3",
    environment: "original Python cetian sources executed unmodified (fixtures)",
    oraclePackId: "horosa-web-3.11.3-cetian-local-js",
  },
  generatedAt: new Date().toISOString(),
  generatedBy: "acceptance/inventory/tools/build-cetian.mjs",
  sourceRoots: ["astropy/astrostudy/cetian_ziwei.py", "astropy/astrostudy/cetian_yiyu.py"],
  items,
};

const contract = {
  contractVersion: 1,
  technique: "cetian",
  displayName: "策天飞星",
  status: "draft",
  generatedBy: "acceptance/inventory/tools/build-cetian.mjs",
  oracleTarget: { product: "Horosa Web", version: "3.11.3", oraclePackId: "horosa-web-3.11.3-cetian-local-js" },
  inputs: {
    lunar_year: { type: "integer", precision: "C0" },
    lunar_month: { type: "integer", precision: "C0" },
    lunar_day: { type: "integer", precision: "C0" },
    is_leap_month: { type: "boolean", precision: "C0" },
    hour_branch: { type: "integer", precision: "C0" },
    gender: { type: "string", precision: "C0" },
    year: { type: "integer", precision: "C0" },
    month: { type: "integer", precision: "C0" },
    day: { type: "integer", precision: "C0" },
    hour: { type: "integer", precision: "C0" },
    minute: { type: "integer", precision: "C0" },
    timezone: { type: "number", precision: "C0" },
    latitude: { type: "number", precision: "C2" },
    longitude: { type: "number", precision: "C2" },
    method: { type: "enum", precision: "C0", values: ["book", "kentang"] },
    sourceMethod: { type: "string", precision: "C0" },
  },
  outputs: {
    lunarCore: { type: "object", precision: "C3" },
    chart: { type: "object", precision: "C3" },
    mingGong: { type: "object", precision: "C3" },
    shenGong: { type: "object", precision: "C3" },
    stars: { type: "array", precision: "C3" },
    sihua: { type: "object", precision: "C3" },
    natalCore: { type: "object", precision: "C3" },
    yiyu: { type: "object", precision: "C3" },
  },
  branches: [{ id: "BR.CETIAN.METHOD", option: "method", values: ["book", "kentang"], precision: "C0" }],
  errors: [{ code: "INVALID_METHOD", when: "缺 method → 400 INVALID_INPUT", precision: "C6" }],
  sideEffects: { storage: [], network: [], random: false, files: [], aiSnapshot: false },
};

fs.writeFileSync(path.join(ROOT, "acceptance/inventory/techniques/cetian.json"), JSON.stringify(inventory, null, 2) + "\n");
fs.writeFileSync(path.join(ROOT, "acceptance/contracts/cetian.contract.json"), JSON.stringify(contract, null, 2) + "\n");
console.log(`wrote cetian inventory=${items.length}`);
