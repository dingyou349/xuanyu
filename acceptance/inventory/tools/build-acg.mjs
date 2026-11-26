#!/usr/bin/env node
/** Seed the acg (辅盘·占星地图) inventory + contract from the original-source fixture. */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../..");
const fixture = require(path.join(ROOT, "web/tests/fixtures/acg-original-source-oracle.json"));
const SOURCE = "astropy/astrostudy/acg/ACGraph.py + components/acg/*";
const item = (key, aspect, description, precision = "C3") => ({
  id: `HB.DESTINY.ACG.${aspect}.${key}`, domain: "DESTINY", technique: "acg", subTechnique: null, tab: null,
  aspect, description, sourceRef: SOURCE, uiRef: null,
  contractRef: "acceptance/contracts/acg.contract.json", precisionClass: precision,
  status: "unverified", owner: "TBD", oracleCaseIds: [], evidence: [], notes: "",
});
const engineCases = (fixture.acgBackend.cases || []).map((_, i) => `acg-engine-${String(i).padStart(3, "0")}`);
const fullCases = (fixture.acgBackend.full || []).map((_, i) => `acg-full-${String(i).padStart(2, "0")}`);
const jsCases = (fixture.jsCases || []).map((_, i) => `acg-js-${String(i).padStart(3, "0")}`);
const items = [
  item("CHART", "INPUT", "本命盘时间/地点/黄道/分宫入参", "C0"),
  item("CLICK_POINT", "INPUT", "落点经纬度（/location/acgpoint）", "C0"),
  item("MUNDANE_WINDOW", "INPUT", "世运事件类型/方向/起始日（/location/acgevent）", "C0"),
  item("META", "OUTPUT", "jd/gmst/obliquity/birth/mode/coord 元数据"),
  item("PLANET_LINES", "OUTPUT", "每行星 MC/IC 经线与 ASC/DESC 曲线"),
  item("LOCAL_SPACE", "OUTPUT", "本地空间线/方位高度"),
  item("ASPECT_ANTISCIA", "OUTPUT", "相位经线/映点/振动/东西点/顶点"),
  item("GEODETIC", "OUTPUT", "地心/大地测量线"),
  item("CUSPS", "OUTPUT", "宫尖线"),
  item("LOTS_MIDPOINTS", "OUTPUT", "阿拉伯点/中点线"),
  item("PARANS_STARS", "OUTPUT", "帕兰/恒星线"),
  item("POINT_REPORT", "OUTPUT", "落点分析（迁移四轴/宫尖/敏感点）"),
  item("MUNDANE_EVENT", "OUTPUT", "世运事件时刻"),
  item("MODE_MUNDO", "BRANCH", "mode=mundo：黄道/世界线口径"),
  item("MODE_ZODIAC", "BRANCH", "mode=zodiac：黄道口径"),
  item("COORD_GEO", "BRANCH", "coord=geo：地心坐标"),
  item("COORD_HELIO", "BRANCH", "coord=helio：日心坐标"),
  item("COORD_TOPO", "BRANCH", "coord=topo：地面坐标"),
  item("INVALID_CLICK", "ERROR", "落点缺少 clickLat/clickLon 返回 INVALID_INPUT", "C6"),
];
for (const it of items.filter((x) => x.aspect === "BRANCH")) {
  const [option, value] = it.id.split(".").pop() === "MODE_MUNDO" ? ["mode", "mundo"]
    : it.id.split(".").pop() === "MODE_ZODIAC" ? ["mode", "zodiac"]
    : it.id.split(".").pop() === "COORD_GEO" ? ["coord", "geo"]
    : it.id.split(".").pop() === "COORD_HELIO" ? ["coord", "helio"]
    : ["coord", "topo"];
  it.notes = `option=${option}; value=${value}`;
}
const itemCases = {
  CHART: jsCases.slice(0, 12),
  META: engineCases,
  PLANET_LINES: engineCases.concat(fullCases),
  LOCAL_SPACE: engineCases.concat(fullCases),
  ASPECT_ANTISCIA: engineCases.concat(fullCases),
  GEODETIC: engineCases.concat(fullCases),
  CUSPS: engineCases.concat(fullCases),
  LOTS_MIDPOINTS: engineCases.concat(fullCases),
  PARANS_STARS: engineCases.concat(fullCases),
  POINT_REPORT: fullCases,
  MUNDANE_EVENT: [fullCases[0]].filter(Boolean),
  MODE_MUNDO: engineCases,
  MODE_ZODIAC: engineCases,
  COORD_GEO: engineCases,
  COORD_HELIO: engineCases,
  COORD_TOPO: engineCases,
};
for (const it of items) it.oracleCaseIds = itemCases[it.id.split(".").pop()] || [];
const inventory = { schemaVersion: 1, technique: "acg", displayName: "占星地图",
  oracleTarget: { product: "Horosa Web", version: "3.11.3", environment: "original ACGraph.py executed by Python + original acg JS executed by esbuild (fixture)", oraclePackId: "horosa-web-3.11.3-acg-local-js" },
  generatedAt: new Date().toISOString(), generatedBy: "acceptance/inventory/tools/build-acg.mjs", sourceRoots: [SOURCE], items };
const contract = { contractVersion: 1, technique: "acg", displayName: "占星地图", status: "draft",
  generatedBy: "acceptance/inventory/tools/build-acg.mjs",
  oracleTarget: { product: "Horosa Web", version: "3.11.3", oraclePackId: "horosa-web-3.11.3-acg-local-js" },
  inputs: { date: { type: "string", precision: "C0" }, time: { type: "string", precision: "C0" }, zone: { type: "string", precision: "C0" }, lat: { type: "string", precision: "C0" }, lon: { type: "string", precision: "C0" }, clickLat: { type: "number", precision: "C0" }, clickLon: { type: "number", precision: "C0" } },
  outputs: {
    meta: { type: "object", precision: "C3" }, planets: { type: "object", precision: "C3" },
    pointReport: { type: "object", precision: "C3" }, mundaneEvent: { type: "object", precision: "C3" },
  },
  branches: [
    { id: "BR.ACG.MODE", option: "mode", values: ["mundo", "zodiac"], precision: "C3" },
    { id: "BR.ACG.COORD", option: "coord", values: ["geo", "helio", "topo"], precision: "C3" },
  ],
  errors: [{ code: "INVALID_CLICK", when: "acgpoint 缺少 clickLat/clickLon", precision: "C6" }],
  sideEffects: { storage: [], network: [], files: [], random: false, aiSnapshot: true } };
fs.writeFileSync(path.join(ROOT, "acceptance/inventory/techniques/acg.json"), JSON.stringify(inventory, null, 2) + "\n");
fs.writeFileSync(path.join(ROOT, "acceptance/contracts/acg.contract.json"), JSON.stringify(contract, null, 2) + "\n");
console.log(`wrote acg inventory=${items.length} engineCases=${engineCases.length} jsCases=${jsCases.length}`);
