#!/usr/bin/env node
/**
 * Seed the yizhangjing (一掌经) inventory + draft contract.
 *
 * Run: node acceptance/inventory/tools/build-yizhangjing.mjs
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../..");
const SRC = "astrostudyui/src/utils/yizhangjingLocal.js";
const CORE = "web/src/platform/yizhangjing/yizhangjingLocal.js";

const item = (key, aspect, description, notes = "") => ({
  id: `HB.DESTINY.YIZHANGJING.${aspect}.${key}`,
  domain: "DESTINY",
  technique: "yizhangjing",
  subTechnique: null,
  tab: null,
  aspect,
  description,
  sourceRef: `${SRC}:227`,
  uiRef: null,
  contractRef: "acceptance/contracts/yizhangjing.contract.json",
  precisionClass: aspect === "ERROR" ? "C6" : "C3",
  status: "unverified",
  owner: "TBD",
  oracleCaseIds: [],
  evidence: [],
  notes,
});

const items = [
  item("YEAR_BRANCH", "INPUT", "生年支"),
  item("MONTH_DAY", "INPUT", "农历月/日"),
  item("HOUR_BRANCH", "INPUT", "生时支"),
  item("GENDER", "INPUT", "性别（0 女 / 1 男）"),
  item("EARLY_ZI", "INPUT", "早子时调整（zaoZiAdjust）"),
  item("FOUR_PALACES", "OUTPUT", "四柱四宫（年/月/日/时支序）"),
  item("MING_GONG", "OUTPUT", "命宫（支/星）"),
  item("RENSHI", "OUTPUT", "人事十二宫"),
  item("PILLARS", "OUTPUT", "逐柱星曜/道/品级/掌位"),
  item("NINE_GRADE", "OUTPUT", "九品格"),
  item("DAYUN", "OUTPUT", "大限十步"),
  item("XIAOXIAN", "OUTPUT", "小限起宫与流年"),
  item("FLOW", "OUTPUT", "流年十二神（A/B/C 套）"),
  item("INVALID_INPUT", "ERROR", "非法年支/时支/月日 → null（fail-closed）"),
];
const branches = {
  shunniRule: ["yangNanYinNv", "menShunNvNi"],
  mingGongMethod: ["shiShang", "shuZhiMao"],
  dayunLength: ["7", "10"],
  dayunStartAge: ["mi", "age1"],
  xiaoxianStart: ["ri", "yue"],
  flowShenSet: ["A", "B", "C"],
  gradeSet: ["standard", "variant"],
};
const BRANCH_IDS = {
  shunniRule: "SHUNNI_RULE",
  mingGongMethod: "MINGGONG_METHOD",
  dayunLength: "DAYUN_LENGTH",
  dayunStartAge: "DAYUN_START",
  xiaoxianStart: "XIAOXIAN_START",
  flowShenSet: "FLOW_SET",
  gradeSet: "GRADE_SET",
};
for (const [option, values] of Object.entries(branches)) {
  for (const value of values) {
    items.push(item(`${BRANCH_IDS[option]}.${String(value).toUpperCase()}`, "BRANCH", `${option} = ${value}`, `option=${option}; value=${value}`));
  }
}

const inventory = {
  schemaVersion: 1,
  technique: "yizhangjing",
  displayName: "一掌经",
  oracleTarget: {
    product: "Horosa Web",
    version: "3.11.3",
    environment: "astrostudyui/src/utils/yizhangjingLocal.js (esbuild bundle)",
    oraclePackId: "horosa-web-3.11.3-yizhangjing-local-js",
  },
  generatedAt: new Date().toISOString(),
  generatedBy: "acceptance/inventory/tools/build-yizhangjing.mjs",
  sourceRoots: [SRC, "astrostudyui/src/utils/yizhangjingReport.js"],
  items,
};

const contract = {
  contractVersion: 1,
  technique: "yizhangjing",
  displayName: "一掌经",
  status: "draft",
  generatedBy: "acceptance/inventory/tools/build-yizhangjing.mjs",
  oracleTarget: {
    product: "Horosa Web",
    version: "3.11.3",
    oraclePackId: "horosa-web-3.11.3-yizhangjing-local-js",
  },
  inputs: {
    yearBranch: { type: "enum", precision: "C0", values: ["子", "丑", "寅", "卯", "辰", "巳", "午", "未", "申", "酉", "戌", "亥"] },
    month: { type: "integer", precision: "C0", min: 1, max: 12 },
    day: { type: "integer", precision: "C0", min: 1, max: 30 },
    hourBranch: { type: "enum", precision: "C0", values: ["子", "丑", "寅", "卯", "辰", "巳", "午", "未", "申", "酉", "戌", "亥"] },
    gender: { type: "enum", precision: "C0", values: [0, 1] },
    opts: { type: "object", precision: "C0" },
  },
  outputs: {
    fourIdx: { type: "object", precision: "C0" },
    mingIdx: { type: "integer", precision: "C0" },
    renshi: { type: "array", precision: "C3" },
    pillars: { type: "array", precision: "C3" },
    nineGrade: { type: "string", precision: "C3" },
    dayun: { type: "array", precision: "C3" },
    xiaoxian: { type: "object", precision: "C3" },
    flow: { type: "array", precision: "C3" },
  },
  branches: Object.entries(branches).map(([option, values]) => ({
    id: `BR.YIZHANGJING.${BRANCH_IDS[option]}`,
    option,
    values,
    precision: "C0",
  })),
  errors: [{ code: "INVALID_INPUT", when: "yearBranch/hourBranch 非法或 month/day 缺失", precision: "C6" }],
  sideEffects: { storage: [], network: [], random: false, files: [], aiSnapshot: false },
};

fs.writeFileSync(path.join(ROOT, "acceptance/inventory/techniques/yizhangjing.json"), JSON.stringify(inventory, null, 2) + "\n");
fs.writeFileSync(path.join(ROOT, "acceptance/contracts/yizhangjing.contract.json"), JSON.stringify(contract, null, 2) + "\n");
console.log(`wrote yizhangjing inventory=${items.length} branches=${Object.keys(branches).length}`);
