#!/usr/bin/env node
/** Seed the direction (星运) inventory + contract. */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../..");
const SOURCE = "components/direction/AstroDirectMain.js + AstroPrimaryDirectionChart.js";
const item = (key, aspect, description, precision = "C3", notes = "") => ({
  id: `HB.DESTINY.DIRECTION.${aspect}.${key}`, domain: "DESTINY", technique: "direction", subTechnique: null, tab: null,
  aspect, description, sourceRef: SOURCE, uiRef: null,
  contractRef: "acceptance/contracts/direction.contract.json", precisionClass: precision,
  status: "unverified", owner: "TBD", oracleCaseIds: [], evidence: [], notes,
});
const items = [
  item("CHART", "INPUT", "本命盘时间/地点/黄道/分宫入参", "C0"),
  item("PRIMARY_DIRECTIONS", "OUTPUT", "主限法事件行（弧/迫星/应星/类别/日期）"),
  item("PDTYPE_ZODIAC", "BRANCH", "pdtype=0：In Zodiaco", "C3", "option=pdtype; value=0"),
  item("PDTYPE_MUNDO", "BRANCH", "pdtype=1：In Mundo", "C3", "option=pdtype; value=1"),
  item("DIRECTION_DIRECT", "BRANCH", "pdConverse=0：顺推", "C3", "option=pdConverse; value=0"),
  item("DIRECTION_CONVERSE", "BRANCH", "pdConverse=1：逆推", "C3", "option=pdConverse; value=1"),
  item("ANTISCIA_OFF", "BRANCH", "pdAntiscia=0：不含映点", "C3", "option=pdAntiscia; value=0"),
  item("ANTISCIA_ON", "BRANCH", "pdAntiscia=1：含映点", "C3", "option=pdAntiscia; value=1"),
  item("TERMS_OFF", "BRANCH", "pdTerms=0：不含界", "C3", "option=pdTerms; value=0"),
  item("TERMS_ON", "BRANCH", "pdTerms=1：含界", "C3", "option=pdTerms; value=1"),
  item("SECONDARY", "OUTPUT", "次限推运（委托 secondary 清单）", "C3"),
  item("PROFECTION", "OUTPUT", "小限（委托 profection 清单）", "C3"),
  item("SOLAR_ARC", "OUTPUT", "太阳弧（委托 solararc 清单）", "C3"),
  item("PLANETARY_ARC", "OUTPUT", "行星弧（委托 planetaryarc 清单）", "C3"),
  item("SOLAR_RETURN", "OUTPUT", "太阳返照（委托 solarreturn 清单）", "C3"),
  item("LUNAR_RETURN", "OUTPUT", "月亮返照（委托 lunarreturn 清单）", "C3"),
  item("ZODIACAL_RELEASE", "OUTPUT", "黄道释放（委托 zodiacalrelease 清单）", "C3"),
];
const inventory = { schemaVersion: 1, technique: "direction", displayName: "星运",
  oracleTarget: { product: "Horosa Windows", version: "3.11.3", environment: "pinned 90269b7e signed /predict/pd + original direction tests", oraclePackId: "horosa-win-3.11.3-snapshot-90269b7e" },
  generatedAt: new Date().toISOString(), generatedBy: "acceptance/inventory/tools/build-direction.mjs", sourceRoots: [SOURCE], items };
const contract = { contractVersion: 1, technique: "direction", displayName: "星运", status: "draft",
  generatedBy: "acceptance/inventory/tools/build-direction.mjs",
  oracleTarget: { product: "Horosa Windows", version: "3.11.3", oraclePackId: "horosa-win-3.11.3-snapshot-90269b7e" },
  inputs: { date: { type: "string", precision: "C0" }, time: { type: "string", precision: "C0" }, zone: { type: "string", precision: "C0" }, lat: { type: "string", precision: "C0" }, lon: { type: "string", precision: "C0" }, hsys: { type: "number", precision: "C0" }, zodiacal: { type: "number", precision: "C0" } },
  outputs: { pd: { type: "array", precision: "C3" } },
  branches: [
    { id: "BR.DIRECTION.PDTYPE", option: "pdtype", values: ["0", "1"], precision: "C3" },
    { id: "BR.DIRECTION.CONVERSE", option: "pdConverse", values: ["0", "1"], precision: "C3" },
    { id: "BR.DIRECTION.ANTISCIA", option: "pdAntiscia", values: ["0", "1"], precision: "C3" },
    { id: "BR.DIRECTION.TERMS", option: "pdTerms", values: ["0", "1"], precision: "C3" },
  ],
  errors: [],
  sideEffects: { storage: [], network: [], files: [], random: false, aiSnapshot: true } };
fs.writeFileSync(path.join(ROOT, "acceptance/inventory/techniques/direction.json"), JSON.stringify(inventory, null, 2) + "\n");
fs.writeFileSync(path.join(ROOT, "acceptance/contracts/direction.contract.json"), JSON.stringify(contract, null, 2) + "\n");
console.log(`wrote direction inventory=${items.length}`);
