#!/usr/bin/env node
/** Seed the gong12 (十二串宫) inventory + contract. */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../..");
const SOURCE = "astrostudysrv/astrostudy/src/main/java/spacex/astrostudy/helper/Gong12Helper.java";
const item = (key, aspect, description, precision = "C3") => ({
  id: `HB.DESTINY.GONG12.${aspect}.${key}`, domain: "DESTINY", technique: "gong12", subTechnique: null, tab: null,
  aspect, description, sourceRef: SOURCE, uiRef: null,
  contractRef: "acceptance/contracts/gong12.contract.json", precisionClass: precision,
  status: "unverified", owner: "TBD", oracleCaseIds: [], evidence: [], notes: "",
});
const items = [
  item("GAN_ZHI", "INPUT", "天干或地支基点（22 个合法值）", "C0"),
  item("GAN_STARS", "OUTPUT", "十干串宫（金镖门星表）"),
  item("ZHI_STARS", "OUTPUT", "十二支串宫（金镖门星表）"),
  item("GAN_SU_STARS", "OUTPUT", "十干苏国圣串宫星"),
  item("ZHI_SU_STARS", "OUTPUT", "十二支苏国圣串宫星"),
  item("BASIS", "OUTPUT", "干支归一后的基点地支（天干经 ganTongZi 寄支）"),
  item("CATALOG_STARS", "OUTPUT", "金镖门串宫星表"),
  item("CATALOG_STAR_SU", "OUTPUT", "苏国圣串宫星表"),
  item("CATALOG_STAR_TYPE_SU", "OUTPUT", "苏国圣串宫星类表"),
  item("CATALOG_GODS", "OUTPUT", "宫位神煞/星曜/卦位表"),
  item("CATALOG_GAN_TONG_ZI", "OUTPUT", "天干寄支表"),
  item("INVALID_GZ", "ERROR", "非干非支入参按原版口径拒绝（干或支错误）", "C6"),
];
const inventory = { schemaVersion: 1, technique: "gong12", displayName: "十二串宫",
  oracleTarget: { product: "Horosa Windows", version: "3.11.3", environment: "original Gong12Helper Java executed on JDK (fixture)", oraclePackId: "horosa-win-3.11.3-gong12-java-source" },
  generatedAt: new Date().toISOString(), generatedBy: "acceptance/inventory/tools/build-gong12.mjs", sourceRoots: [SOURCE, "Gong12Helper.java + gong12.json + gong12Su.json"], items };
const contract = { contractVersion: 1, technique: "gong12", displayName: "十二串宫", status: "draft",
  generatedBy: "acceptance/inventory/tools/build-gong12.mjs",
  oracleTarget: { product: "Horosa Windows", version: "3.11.3", oraclePackId: "horosa-win-3.11.3-gong12-java-source" },
  inputs: { "干支": { type: "string", precision: "C0" } },
  outputs: {
    basis: { type: "string", precision: "C3" },
    "干": { type: "array", precision: "C3" },
    "支": { type: "array", precision: "C3" },
    "干苏": { type: "array", precision: "C3" },
    "支苏": { type: "array", precision: "C3" },
    stars: { type: "array", precision: "C3" },
    starSu: { type: "array", precision: "C3" },
    starTypeSu: { type: "object", precision: "C3" },
    gods: { type: "array", precision: "C3" },
    ganTongZi: { type: "object", precision: "C3" },
  },
  branches: [], errors: [{ code: "INVALID_GZ", when: "入参既非天干也非地支（含空串、组合干支、数字、拉丁字母）", precision: "C6" }],
  sideEffects: { storage: [], network: [], files: [], random: false, aiSnapshot: false } };
fs.writeFileSync(path.join(ROOT, "acceptance/inventory/techniques/gong12.json"), JSON.stringify(inventory, null, 2) + "\n");
fs.writeFileSync(path.join(ROOT, "acceptance/contracts/gong12.contract.json"), JSON.stringify(contract, null, 2) + "\n");
console.log(`wrote gong12 inventory=${items.length}`);
