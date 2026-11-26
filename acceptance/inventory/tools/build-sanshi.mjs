#!/usr/bin/env node
/**
 * Seed the sanshi (三式合一) inventory from the vendored frontend helpers.
 *
 * Run: node acceptance/inventory/tools/build-sanshi.mjs
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../..");
const OUT = path.join(ROOT, "acceptance/inventory/techniques/sanshi.json");

const CORE = "astrostudyui/src/components/sanshi/SanShiUnitedMain.js";
const SECTIONS = "astrostudyui/src/components/sanshi/sanshiSnapshotSections.js";

const items = [
  ["GANZHI_SPLIT", "干支拆分（splitGanZhi）", `${CORE}:674`],
  ["GANZHI_PARTS", "干支四部（getGanzhiParts）", `${CORE}:689`],
  ["TIANJIANG_SHORT", "天将短名（shortTianJiang）", `${CORE}:657`],
  ["SNAPSHOT_SECTIONS", "AI 快照分区解析（parseSnapshotSections）", `${SECTIONS}:49`],
  ["LIURENG_LAYOUT", "六壬天地盘（buildLiuRengLayout）", `${CORE}:905`],
  ["KE_DATA", "四课（buildKeData）", `${CORE}:969`],
  ["SAN_CHUAN", "三传（buildSanChuan）", `${CORE}:1008`],
  ["WEAK_SOLID", "外圈虚实红绿点（buildSanshiWeakSolid）", `${CORE}:1124`],
  ["XUN", "旬首/旬仪/本旬/空亡（computeSanshiXun）", `${CORE}:1171`],
  ["OUTER_DATA", "外圈宫位与星曜分宫（buildOuterData）", `${CORE}:1184`],
].map(([key, description, sourceRef]) => ({
  id: `HB.DIVINATION.SANSHI.OUTPUT.${key}`,
  domain: "DIVINATION",
  technique: "sanshi",
  subTechnique: null,
  tab: null,
  aspect: "OUTPUT",
  description,
  sourceRef,
  uiRef: null,
  contractRef: "acceptance/contracts/sanshi.contract.json#outputs",
  precisionClass: "C3",
  status: "unverified",
  owner: "TBD",
  oracleCaseIds: [],
  evidence: [],
  notes: "",
}));

const inventory = {
  schemaVersion: 1,
  technique: "sanshi",
  displayName: "三式合一（奇门·太乙·六壬）",
  oracleTarget: {
    product: "Horosa Web",
    version: "3.11.3",
    environment: "astrostudyui/src/components/sanshi pure helpers (esbuild bundle)",
    oraclePackId: "horosa-web-3.11.3-sanshi-local-js",
  },
  generatedAt: new Date().toISOString(),
  generatedBy: "acceptance/inventory/tools/build-sanshi.mjs",
  sourceRoots: [CORE, SECTIONS],
  items,
};

fs.writeFileSync(OUT, JSON.stringify(inventory, null, 2) + "\n", "utf8");
console.log(`wrote ${path.relative(ROOT, OUT)} items=${items.length}`);
