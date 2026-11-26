#!/usr/bin/env node
/**
 * Seed the suzhan (宿盘) inventory + contract.
 *
 * Run: node acceptance/inventory/tools/build-suzhan.mjs
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../..");
const SRC = "astrostudyui/src/components/suzhan/SuZhanMain.js";
const item = (key, aspect, description, notes = "", precision = "C3") => ({
  id: `HB.DIVINATION.SUZHAN.${aspect}.${key}`,
  domain: "DIVINATION",
  technique: "suzhan",
  subTechnique: null,
  tab: null,
  aspect,
  description,
  sourceRef: SRC,
  uiRef: null,
  contractRef: "acceptance/contracts/suzhan.contract.json",
  precisionClass: aspect === "ERROR" ? "C6" : precision,
  status: "unverified",
  owner: "TBD",
  oracleCaseIds: [],
  evidence: [],
  notes,
});

const items = [
  item("FIELDS", "INPUT", "日期/时刻/时区/经纬度/宿度制/盘型/宫起法"),
  item("CHART", "INPUT", "星历盘（宫位/星曜/宿度）"),
  item("PLANET_DISPLAY", "INPUT", "星曜显示过滤"),
  item("SNAPSHOT", "OUTPUT", "宿盘 AI 快照文本"),
  item("HOUSE_OBJECT_LINES", "OUTPUT", "人事十二宫宫位与星曜行"),
  item("HOUSE_SU_LINES", "OUTPUT", "二十八宿落宫行"),
  item("HOUSE_SU_TABLE", "OUTPUT", "二十八宿折表"),
  item("SU28_LINES", "OUTPUT", "二十八宿星曜行"),
  item("ASC_SIGN_INDEX", "OUTPUT", "上升星座宫序"),
  item("CASE_OPTIONS", "OUTPUT", "事盘选项"),
  item("HELPERS", "OUTPUT", "宿盘纯工具（splitDegree/msg/宫型名/宿名等）"),
  item("CHART_SHAPE.0", "BRANCH", "圆形盘", "option=szshape; value=0", "C0"),
  item("CHART_SHAPE.1", "BRANCH", "方形盘", "option=szshape; value=1", "C0"),
];

const inventory = {
  schemaVersion: 1,
  technique: "suzhan",
  displayName: "宿盘",
  oracleTarget: {
    product: "Horosa Web",
    version: "3.11.3",
    environment: "original SuZhanMain pure functions executed in node (fixture)",
    oraclePackId: "horosa-web-3.11.3-suzhan-local-js",
  },
  generatedAt: new Date().toISOString(),
  generatedBy: "acceptance/inventory/tools/build-suzhan.mjs",
  sourceRoots: [SRC, "web/tests/fixtures/suzhan-original-source-oracle.json"],
  items,
};

const contract = {
  contractVersion: 1,
  technique: "suzhan",
  displayName: "宿盘",
  status: "draft",
  generatedBy: "acceptance/inventory/tools/build-suzhan.mjs",
  oracleTarget: { product: "Horosa Web", version: "3.11.3", oraclePackId: "horosa-web-3.11.3-suzhan-local-js" },
  inputs: {
    fields: { type: "object", precision: "C0" },
    chart: { type: "object", precision: "C3" },
    planetDisplay: { type: "array", precision: "C0" },
    value: { type: "any", precision: "C0" },
  },
  outputs: {
    snapshot: { type: "string", precision: "C3" },
    houseObjectLines: { type: "array", precision: "C3" },
    houseSuLines: { type: "array", precision: "C3" },
    houseSuTable: { type: "array", precision: "C3" },
    su28Lines: { type: "array", precision: "C3" },
    ascSignIndex: { type: "integer", precision: "C0" },
    caseOptions: { type: "object", precision: "C3" },
    helpers: { type: "any", precision: "C3" },
  },
  branches: [{ id: "BR.SUZHAN.CHART_SHAPE", option: "szshape", values: ["0", "1"], precision: "C0" }],
  errors: [],
  sideEffects: { storage: [], network: [], random: false, files: [], aiSnapshot: false },
};

fs.writeFileSync(path.join(ROOT, "acceptance/inventory/techniques/suzhan.json"), JSON.stringify(inventory, null, 2) + "\n");
fs.writeFileSync(path.join(ROOT, "acceptance/contracts/suzhan.contract.json"), JSON.stringify(contract, null, 2) + "\n");
console.log(`wrote suzhan inventory=${items.length}`);
