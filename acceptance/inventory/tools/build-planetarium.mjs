#!/usr/bin/env node
/** Seed the planetarium (天文馆) inventory + contract from the original-source fixture + chart3d delegation. */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../..");
const fixture = require(path.join(ROOT, "web/tests/fixtures/planetarium-original-source-oracle.json"));
const chart3d = require(path.join(ROOT, "acceptance/inventory/techniques/chart3d.json"));
const SOURCE = "components/planetarium/* + services/planetarium.js";
const item = (key, aspect, description, precision = "C3") => ({
  id: `HB.DESTINY.PLANETARIUM.${aspect}.${key}`, domain: "DESTINY", technique: "planetarium", subTechnique: null, tab: null,
  aspect, description, sourceRef: SOURCE, uiRef: null,
  contractRef: "acceptance/contracts/planetarium.contract.json", precisionClass: precision,
  status: "unverified", owner: "TBD", oracleCaseIds: [], evidence: [], notes: "",
});
const projectionIds = fixture.cases.filter((c) => c.module === "projection").map((_, i) => `planetarium-projection-${String(i).padStart(4, "0")}`);
const layerIds = fixture.cases.filter((c) => c.module === "layers").map((_, i) => `planetarium-layers-${String(i).padStart(3, "0")}`);
const items = [
  item("DATE_TIME_GEO", "INPUT", "观测日期/时刻/时区/经纬度/星等限/叠加层开关", "C0"),
  item("PROJECTION", "OUTPUT", "球面投影/坐标换算（deg/rad、赤道/地平/黄道）"),
  item("LAYERS", "OUTPUT", "七图层（地平/赤道/黄道/黄道十二宫/宫位/宿度/北斗）"),
  item("SKY_STATE", "OUTPUT", "行星/恒星/升落/轨迹天球状态（委托 chart3d 与原生星历）"),
  item("BSC5_CATALOG", "OUTPUT", "原版 BSC5 星表（8404 颗）解析"),
  item("TEXTURES", "OUTPUT", "星空/地球纹理资源与坐标映射"),
];
const map = {
  DATE_TIME_GEO: projectionIds.slice(0, 24),
  PROJECTION: projectionIds,
  LAYERS: layerIds,
  SKY_STATE: [...new Set(chart3d.items.flatMap((i) => i.oracleCaseIds || []))],
  BSC5_CATALOG: ["planetarium-bsc5-catalog"],
  TEXTURES: ["planetarium-textures"],
};
for (const it of items) it.oracleCaseIds = map[it.id.split(".").pop()] || [];
const inventory = { schemaVersion: 1, technique: "planetarium", displayName: "天文馆",
  oracleTarget: { product: "Horosa Web", version: "3.11.3", environment: "original planetarium JS/Python state executed by esbuild (fixture) + chart3d", oraclePackId: "horosa-web-3.11.3-planetarium-local-js" },
  generatedAt: new Date().toISOString(), generatedBy: "acceptance/inventory/tools/build-planetarium.mjs", sourceRoots: [SOURCE], items };
const contract = { contractVersion: 1, technique: "planetarium", displayName: "天文馆", status: "draft",
  generatedBy: "acceptance/inventory/tools/build-planetarium.mjs",
  oracleTarget: { product: "Horosa Web", version: "3.11.3", oraclePackId: "horosa-web-3.11.3-planetarium-local-js" },
  inputs: { date: { type: "string", precision: "C0" }, time: { type: "string", precision: "C0" }, zone: { type: "string", precision: "C0" }, lat: { type: "number", precision: "C0" }, lon: { type: "number", precision: "C0" } },
  outputs: { projection: { type: "object", precision: "C3" }, layers: { type: "object", precision: "C3" }, state: { type: "object", precision: "C3" } },
  branches: [], errors: [],
  sideEffects: { storage: [], network: [], files: ["bsc5-horosa.json"], random: false, aiSnapshot: false } };
fs.writeFileSync(path.join(ROOT, "acceptance/inventory/techniques/planetarium.json"), JSON.stringify(inventory, null, 2) + "\n");
fs.writeFileSync(path.join(ROOT, "acceptance/contracts/planetarium.contract.json"), JSON.stringify(contract, null, 2) + "\n");
console.log(`wrote planetarium inventory=${items.length} projection=${projectionIds.length} layers=${layerIds.length}`);
