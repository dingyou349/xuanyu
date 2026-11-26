#!/usr/bin/env node
/** Seed the horary (卜卦) inventory + contract. */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../..");
const item = (key, aspect, description, notes = "", precision = "C3") => ({
  id: `HB.DESTINY.HORARY.${aspect}.${key}`,
  domain: "DESTINY", technique: "horary", subTechnique: null, tab: null, aspect, description,
  sourceRef: "astrostudyui/src/components/horary", uiRef: null,
  contractRef: "acceptance/contracts/horary.contract.json",
  precisionClass: aspect === "ERROR" ? "C6" : precision,
  status: "unverified", owner: "TBD", oracleCaseIds: [], evidence: [], notes,
});
const SCHOOLS = ["classical", "renaissance", "strict", "sequence", "hellenistic", "medieval", "modern"];
const items = [
  item("CHART", "INPUT", "卜卦盘（真实 Result / 旋转派生盘）"),
  item("CATEGORY", "INPUT", "问题类别"),
  item("SCHOOL", "INPUT", "七档流派"),
  item("OPTIONS", "INPUT", "流派覆盖项与评估项"),
  item("JUDGMENT", "OUTPUT", "判定全量（征象星/根本性/完成法/月亮/状态/问法/应期/裁决）"),
  item("SNAPSHOT", "OUTPUT", "AI 快照全文"),
  item("OVERLAY", "OUTPUT", "中栏判读叠层几何数据"),
  ...SCHOOLS.map((s) => item(`SCHOOL.${s.toUpperCase()}`, "BRANCH", `${s} 流派`, `option=school; value=${s}`, "C0")),
];
const inventory = {
  schemaVersion: 1, technique: "horary", displayName: "卜卦盘",
  oracleTarget: { product: "Horosa Web", version: "3.11.3", environment: "original HoraryMain/HoraryJudgment (fixture)", oraclePackId: "horosa-web-3.11.3-horary-local-js" },
  generatedAt: new Date().toISOString(), generatedBy: "acceptance/inventory/tools/build-horary.mjs",
  sourceRoots: ["astrostudyui/src/components/horary"], items,
};
const contract = {
  contractVersion: 1, technique: "horary", displayName: "卜卦盘", status: "draft",
  generatedBy: "acceptance/inventory/tools/build-horary.mjs",
  oracleTarget: { product: "Horosa Web", version: "3.11.3", oraclePackId: "horosa-web-3.11.3-horary-local-js" },
  inputs: {
    result: { type: "object", precision: "C3" },
    category: { type: "string", precision: "C0" },
    school: { type: "enum", precision: "C0", values: SCHOOLS },
    overrides: { type: "object", precision: "C0" },
    assessments: { type: "object", precision: "C0" },
    questionText: { type: "string", precision: "C3" },
    castingCamp: { type: "string", precision: "C0" },
  },
  outputs: {
    judgment: { type: "object", precision: "C3" },
    snapshot: { type: "string", precision: "C3" },
    overlay: { type: "object", precision: "C3" },
  },
  branches: [{ id: "BR.HORARY.SCHOOL", option: "school", values: SCHOOLS, precision: "C0" }],
  errors: [],
  sideEffects: { storage: [], network: [], random: false, files: [], aiSnapshot: false },
};
fs.writeFileSync(path.join(ROOT, "acceptance/inventory/techniques/horary.json"), JSON.stringify(inventory, null, 2) + "\n");
fs.writeFileSync(path.join(ROOT, "acceptance/contracts/horary.contract.json"), JSON.stringify(contract, null, 2) + "\n");
console.log(`wrote horary inventory=${items.length}`);
