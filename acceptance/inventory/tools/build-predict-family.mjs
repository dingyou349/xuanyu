#!/usr/bin/env node
/** Seed inventories + contracts for the predict family (non-secondary). */
import fs from "node:fs";

const SIGNS = ["Aries","Taurus","Gemini","Cancer","Leo","Virgo","Libra","Scorpio","Sagittarius","Capricorn","Aquarius","Pisces"];
const BASE = {
  date: { type: "string", precision: "C3", required: true },
  time: { type: "string", precision: "C3", required: true },
  zone: { type: "string", precision: "C1", required: true },
  latitude: { type: "number", precision: "C2", required: true },
  longitude: { type: "number", precision: "C2", required: true },
  gender: { type: "enum", precision: "C0", values: ["male", "female"], required: true },
  hsys: { type: "integer", precision: "C0", default: 0 },
  zodiacal: { type: "integer", precision: "C0", values: [0, 1], default: 0 },
};
const TARGET = {
  targetDate: { type: "string", precision: "C3", required: true },
  targetTime: { type: "string", precision: "C3", required: true },
  targetZone: { type: "string", precision: "C1" },
  targetLatitude: { type: "number", precision: "C2" },
  targetLongitude: { type: "number", precision: "C2" },
};
const S = "astropy/websrv/webpredictsrv.py";

function item(t, id, aspect, description, sourceRef, precisionClass, notes = "") {
  return { id, domain: "DESTINY", technique: t, subTechnique: null, tab: null, aspect, description,
    sourceRef, uiRef: null, contractRef: `acceptance/contracts/${t}.contract.json#${aspect.toLowerCase()}`,
    precisionClass, status: "unverified", owner: "TBD", oracleCaseIds: [], evidence: [], notes };
}
function inv(t, displayName, items) {
  fs.writeFileSync(`acceptance/inventory/techniques/${t}.json`, JSON.stringify({
    schemaVersion: 1, technique: t, displayName,
    oracleTarget: { product: "Horosa Windows", version: "3.11.x (freeze exact build before recording)",
      environment: "Horosa Windows 3.11.x runtime snapshot (to be frozen)",
      oraclePackId: "horosa-win-3.11.3-snapshot-90269b7e" },
    generatedAt: new Date().toISOString(), generatedBy: "acceptance/inventory/tools/build-predict-family.mjs",
    sourceRoots: ["astropy/websrv/webpredictsrv.py", "astropy/astrostudy/perpredict.py"], items,
  }, null, 2) + "\n");
  console.log(`${t}: ${items.length}`);
}
function con(t, displayName, inputs, branches, outputs) {
  fs.writeFileSync(`acceptance/contracts/${t}.contract.json`, JSON.stringify({
    contractVersion: 1, technique: t, displayName, status: "draft",
    generatedBy: "acceptance/contracts/tools/build-contracts.mjs",
    oracleTarget: { product: "Horosa Windows", version: "3.11.x (freeze exact build before recording)",
      oraclePackId: "horosa-win-3.11.3-snapshot-90269b7e" },
    inputs, outputs, branches, errors: [],
    sideEffects: { storage: [], network: [], random: false, files: [], aiSnapshot: false },
  }, null, 2) + "\n");
}
const U = (t) => t.toUpperCase();
function targetInputs(t, ref) {
  return [
    item(t, `HB.DESTINY.${U(t)}.INPUT.DATE`, "INPUT", "出生日期", ref, "C3"),
    item(t, `HB.DESTINY.${U(t)}.INPUT.TIME`, "INPUT", "出生时刻", ref, "C3"),
    item(t, `HB.DESTINY.${U(t)}.INPUT.ZONE`, "INPUT", "出生时区", ref, "C1"),
    item(t, `HB.DESTINY.${U(t)}.INPUT.LAT`, "INPUT", "出生纬度", ref, "C2"),
    item(t, `HB.DESTINY.${U(t)}.INPUT.LON`, "INPUT", "出生经度", ref, "C2"),
    item(t, `HB.DESTINY.${U(t)}.INPUT.TARGET_DATE`, "INPUT", "目标日期（targetDate）", ref, "C3"),
  ];
}
function outs(t, pairs) {
  return pairs.map(([k, d, r, p]) => item(t, `HB.DESTINY.${U(t)}.OUTPUT.${k}`, "OUTPUT", d, r, p));
}

inv("solarreturn", "西洋太阳返照", [
  ...targetInputs("solarreturn", `${S}:49`),
  ...outs("solarreturn", [
    ["DATE", "返照时刻回显", `${S}:90`, "C3"],
    ["CHART", "返照盘 chart", `${S}:84`, "C2"],
    ["LOTS", "返照盘阿拉伯点", `${S}:84`, "C2"],
    ["DIR_CHART", "定向盘 dirChart", `${S}:90`, "C2"],
  ]),
  item("solarreturn", "HB.DESTINY.SOLARRETURN.BRANCH.TARGET_SOUTH", "BRANCH", "目标地点换南纬", `${S}:92`, "C2", "option=targetLatHemisphere; value=south"),
]);
con("solarreturn", "西洋太阳返照", { ...BASE, ...TARGET },
  [{ id: "BR.SOLARRETURN.TARGET", option: "targetLatHemisphere", values: ["south"], precision: "C2", oracleCases: [] }],
  { date: { type: "string", precision: "C3" }, chart: { type: "object", precision: "C2" },
    lots: { type: "object", precision: "C2" }, dirChart: { type: "object", precision: "C2" } });

inv("lunarreturn", "西洋月亮返照", [
  ...targetInputs("lunarreturn", `${S}:104`),
  ...outs("lunarreturn", [
    ["DATE", "返照时刻回显", `${S}:147`, "C3"],
    ["CHART", "返照盘 chart", `${S}:140`, "C2"],
    ["LOTS", "返照盘阿拉伯点", `${S}:140`, "C2"],
    ["DIR_CHART", "定向盘 dirChart", `${S}:140`, "C2"],
  ]),
  item("lunarreturn", "HB.DESTINY.LUNARRETURN.BRANCH.TARGET_SOUTH", "BRANCH", "目标地点换南纬", `${S}:137`, "C2", "option=targetLatHemisphere; value=south"),
]);
con("lunarreturn", "西洋月亮返照", { ...BASE, ...TARGET },
  [{ id: "BR.LUNARRETURN.TARGET", option: "targetLatHemisphere", values: ["south"], precision: "C2", oracleCases: [] }],
  { date: { type: "string", precision: "C3" }, chart: { type: "object", precision: "C2" },
    lots: { type: "object", precision: "C2" }, dirChart: { type: "object", precision: "C2" } });

inv("profection", "西洋小限", [
  ...targetInputs("profection", `${S}:203`),
  ...outs("profection", [
    ["DATE", "目标时刻回显", `${S}:230`, "C3"],
    ["CHART", "小限盘 chart", `${S}:227`, "C2"],
    ["LOTS", "小限盘阿拉伯点", `${S}:227`, "C2"],
  ]),
]);
con("profection", "西洋小限", { ...BASE, ...TARGET }, [],
  { date: { type: "string", precision: "C3" }, chart: { type: "object", precision: "C2" }, lots: { type: "object", precision: "C2" } });

inv("solararc", "西洋太阳弧", [
  ...targetInputs("solararc", `${S}:245`),
  ...outs("solararc", [
    ["DATE", "目标时刻回显", `${S}:274`, "C3"],
    ["CHART", "太阳弧盘 chart", `${S}:270`, "C2"],
    ["NATAL_CHART", "本命盘 natalChart", `${S}:270`, "C2"],
    ["LOTS", "阿拉伯点", `${S}:270`, "C2"],
  ]),
]);
con("solararc", "西洋太阳弧", { ...BASE, ...TARGET }, [],
  { date: { type: "string", precision: "C3" }, chart: { type: "object", precision: "C2" },
    natalChart: { type: "object", precision: "C2" }, lots: { type: "object", precision: "C2" } });

inv("planetaryarc", "西洋行星弧", [
  ...targetInputs("planetaryarc", `${S}:284`),
  ...outs("planetaryarc", [
    ["DATE", "目标时刻回显", `${S}:300`, "C3"],
    ["ARC_SOURCE", "弧源回显（arcSource）", `${S}:300`, "C3"],
    ["CHART", "行星弧盘 chart", `${S}:300`, "C2"],
    ["NATAL_CHART", "本命盘 natalChart", `${S}:300`, "C2"],
    ["LOTS", "阿拉伯点", `${S}:300`, "C2"],
  ]),
  item("planetaryarc", "HB.DESTINY.PLANETARYARC.BRANCH.ARC_SOURCE.SUN", "BRANCH", "弧源太阳", `${S}:298`, "C0", "option=arcSource; value=Sun"),
  item("planetaryarc", "HB.DESTINY.PLANETARYARC.BRANCH.ARC_SOURCE.MOON", "BRANCH", "弧源月亮（默认）", `${S}:298`, "C0", "option=arcSource; value=Moon"),
]);
con("planetaryarc", "西洋行星弧", {
  ...BASE, ...TARGET,
  arcSource: { type: "enum", precision: "C0", default: "Moon",
    values: ["Moon", "Sun", "Mercury", "Venus", "Mars", "Jupiter", "Saturn", "Uranus", "Neptune", "Pluto", "Node", "Asc", "MC"] },
}, [{ id: "BR.PLANETARYARC.ARC_SOURCE", option: "arcSource", values: ["Sun", "Moon"], precision: "C0", oracleCases: [] }],
  { date: { type: "string", precision: "C3" }, arcSource: { type: "string", precision: "C3" },
    chart: { type: "object", precision: "C2" }, natalChart: { type: "object", precision: "C2" }, lots: { type: "object", precision: "C2" } });

{
  const t = "zodiacalrelease";
  const ref = `${S}:461`;
  inv(t, "西洋黄道星释", [
    item(t, `HB.DESTINY.${U(t)}.INPUT.DATE`, "INPUT", "出生日期", ref, "C3"),
    item(t, `HB.DESTINY.${U(t)}.INPUT.TIME`, "INPUT", "出生时刻", ref, "C3"),
    item(t, `HB.DESTINY.${U(t)}.INPUT.ZONE`, "INPUT", "出生时区", ref, "C1"),
    item(t, `HB.DESTINY.${U(t)}.INPUT.LAT`, "INPUT", "出生纬度", ref, "C2"),
    item(t, `HB.DESTINY.${U(t)}.INPUT.LON`, "INPUT", "出生经度", ref, "C2"),
    item(t, `HB.DESTINY.${U(t)}.OUTPUT.ZR`, "OUTPUT", "黄道星释时间线（zr）", ref, "C2"),
    item(t, "HB.DESTINY.ZODIACALRELEASE.BRANCH.START_SIGN.ARIES", "BRANCH", "起点白羊", ref, "C3", "option=startSign; value=Aries"),
    item(t, "HB.DESTINY.ZODIACALRELEASE.BRANCH.START_SIGN.LEO", "BRANCH", "起点狮子", ref, "C3", "option=startSign; value=Leo"),
    item(t, "HB.DESTINY.ZODIACALRELEASE.BRANCH.STOP_LEVEL.1", "BRANCH", "展开到第 1 层", ref, "C0", "option=stopLevelIdx; value=1"),
    item(t, "HB.DESTINY.ZODIACALRELEASE.BRANCH.STOP_LEVEL.3", "BRANCH", "展开到第 3 层", ref, "C0", "option=stopLevelIdx; value=3"),
  ]);
  con(t, "西洋黄道星释", {
    ...BASE,
    startSign: { type: "enum", precision: "C3", values: SIGNS, default: "Aries" },
    stopLevelIdx: { type: "integer", precision: "C0", default: 1, range: [0, 3] },
  }, [
    { id: "BR.ZODIACALRELEASE.START_SIGN", option: "startSign", values: ["Aries", "Leo"], precision: "C3", oracleCases: [] },
    { id: "BR.ZODIACALRELEASE.STOP_LEVEL", option: "stopLevelIdx", values: ["1", "3"], precision: "C0", oracleCases: [] },
  ], { zr: { type: "array", precision: "C2" } });
}
