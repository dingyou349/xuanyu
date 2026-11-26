#!/usr/bin/env node
/**
 * Seed inventories + draft contracts for the astroextra family:
 * harmonic / draconic / relocation.
 *
 * Run: node acceptance/inventory/tools/build-astroextra.mjs
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../..");
const INV = path.join(ROOT, "acceptance/inventory/techniques");
const CON = path.join(ROOT, "acceptance/contracts");
const SRC = "astropy/astrostudy/astroextra.py";
const SRV = "astropy/websrv/webastroextrasrv.py";

const BASE_INPUTS = {
  date: { type: "string", precision: "C3", required: true },
  time: { type: "string", precision: "C3", required: true },
  zone: { type: "string", precision: "C1", required: true },
  latitude: { type: "number", precision: "C2", required: true },
  longitude: { type: "number", precision: "C2", required: true },
  gender: { type: "enum", precision: "C0", values: ["male", "female"], required: true },
  hsys: { type: "integer", precision: "C0", default: 0 },
  zodiacal: { type: "integer", precision: "C0", values: [0, 1], default: 0 },
};

function item(technique, id, aspect, description, sourceRef, precisionClass, notes = "") {
  return {
    id,
    domain: "DESTINY",
    technique,
    subTechnique: null,
    tab: null,
    aspect,
    description,
    sourceRef,
    uiRef: null,
    contractRef: `acceptance/contracts/${technique}.contract.json#${aspect.toLowerCase()}`,
    precisionClass,
    status: "unverified",
    owner: "TBD",
    oracleCaseIds: [],
    evidence: [],
    notes,
  };
}

function writeInventory(technique, displayName, sourceRoots, items) {
  fs.writeFileSync(path.join(INV, `${technique}.json`), JSON.stringify({
    schemaVersion: 1,
    technique,
    displayName,
    oracleTarget: {
      product: "Horosa Windows",
      version: "3.11.x (freeze exact build before recording)",
      environment: "Horosa Windows 3.11.x runtime snapshot (to be frozen)",
      oraclePackId: "horosa-win-3.11.3-snapshot-90269b7e",
    },
    generatedAt: new Date().toISOString(),
    generatedBy: "acceptance/inventory/tools/build-astroextra.mjs",
    sourceRoots,
    items,
  }, null, 2) + "\n", "utf8");
  console.log(`${technique}: ${items.length} items`);
}

function writeContract(technique, displayName, inputs, branches, outputs) {
  fs.writeFileSync(path.join(CON, `${technique}.contract.json`), JSON.stringify({
    contractVersion: 1,
    technique,
    displayName,
    status: "draft",
    generatedBy: "acceptance/contracts/tools/build-contracts.mjs",
    oracleTarget: {
      product: "Horosa Windows",
      version: "3.11.x (freeze exact build before recording)",
      oraclePackId: "horosa-win-3.11.3-snapshot-90269b7e",
    },
    inputs,
    outputs,
    branches,
    errors: [],
    sideEffects: { storage: [], network: [], random: false, files: [], aiSnapshot: false },
  }, null, 2) + "\n", "utf8");
}

const derivedOutputs = {
  positions: { type: "array", precision: "C2" },
  conjunctions: { type: "array", precision: "C2" },
  chart: { type: "object", precision: "C2" },
};

// ── harmonic ────────────────────────────────────────────────────────────────
{
  const t = "harmonic";
  const items = [
    item(t, "HB.DESTINY.HARMONIC.INPUT.DATE", "INPUT", "出生日期", `${SRC}:1933`, "C3"),
    item(t, "HB.DESTINY.HARMONIC.INPUT.TIME", "INPUT", "出生时刻", `${SRC}:1933`, "C3"),
    item(t, "HB.DESTINY.HARMONIC.INPUT.ZONE", "INPUT", "时区", `${SRC}:1933`, "C1"),
    item(t, "HB.DESTINY.HARMONIC.INPUT.LAT", "INPUT", "纬度", `${SRC}:1933`, "C2"),
    item(t, "HB.DESTINY.HARMONIC.INPUT.LON", "INPUT", "经度", `${SRC}:1933`, "C2"),
    item(t, "HB.DESTINY.HARMONIC.OUTPUT.POSITIONS", "OUTPUT", "调波位置表（natalLon/lon/sign/signlon）", `${SRC}:1941`, "C2"),
    item(t, "HB.DESTINY.HARMONIC.OUTPUT.CONJUNCTIONS", "OUTPUT", "调波合相（0° 相位，orb 可调）", `${SRC}:1954`, "C2"),
    item(t, "HB.DESTINY.HARMONIC.OUTPUT.CHART", "OUTPUT", "调波完整盘对象（与 /chart 同形）", `${SRC}:1957`, "C2"),
    item(t, "HB.DESTINY.HARMONIC.BRANCH.HARMONIC_9", "BRANCH", "默认第 9 调波", `${SRC}:1935`, "C0", "option=harmonic; value=9"),
    item(t, "HB.DESTINY.HARMONIC.BRANCH.HARMONIC_5", "BRANCH", "第 5 调波", `${SRC}:1935`, "C0", "option=harmonic; value=5"),
  ];
  writeInventory(t, "西方调波盘", [SRC, SRV], items);
  writeContract(t, "西方调波盘", { ...BASE_INPUTS, harmonic: { type: "integer", precision: "C0", default: 9, range: [1, 360] } }, [
    { id: "BR.HARMONIC.HARMONIC", option: "harmonic", values: ["9", "5"], precision: "C0", oracleCases: [] },
  ], derivedOutputs);
}

// ── draconic ────────────────────────────────────────────────────────────────
{
  const t = "draconic";
  const items = [
    item(t, "HB.DESTINY.DRACONIC.INPUT.DATE", "INPUT", "出生日期", `${SRC}:2468`, "C3"),
    item(t, "HB.DESTINY.DRACONIC.INPUT.TIME", "INPUT", "出生时刻", `${SRC}:2468`, "C3"),
    item(t, "HB.DESTINY.DRACONIC.INPUT.ZONE", "INPUT", "时区", `${SRC}:2468`, "C1"),
    item(t, "HB.DESTINY.DRACONIC.INPUT.LAT", "INPUT", "纬度", `${SRC}:2468`, "C2"),
    item(t, "HB.DESTINY.DRACONIC.INPUT.LON", "INPUT", "经度", `${SRC}:2468`, "C2"),
    item(t, "HB.DESTINY.DRACONIC.OUTPUT.POSITIONS", "OUTPUT", "龙盘位置表（黄经减北交点）", `${SRC}:2478`, "C2"),
    item(t, "HB.DESTINY.DRACONIC.OUTPUT.CONJUNCTIONS", "OUTPUT", "龙盘合相", `${SRC}:2489`, "C2"),
    item(t, "HB.DESTINY.DRACONIC.OUTPUT.CHART", "OUTPUT", "龙盘完整盘对象", `${SRC}:2492`, "C2"),
  ];
  writeInventory(t, "西方龙首盘", [SRC, SRV], items);
  writeContract(t, "西方龙首盘", BASE_INPUTS, [], derivedOutputs);
}

// ── relocation ──────────────────────────────────────────────────────────────
{
  const t = "relocation";
  const items = [
    item(t, "HB.DESTINY.RELOCATION.INPUT.DATE", "INPUT", "出生日期（UT 不变）", `${SRC}:1995`, "C3"),
    item(t, "HB.DESTINY.RELOCATION.INPUT.TIME", "INPUT", "出生时刻", `${SRC}:1995`, "C3"),
    item(t, "HB.DESTINY.RELOCATION.INPUT.ZONE", "INPUT", "时区", `${SRC}:1995`, "C1"),
    item(t, "HB.DESTINY.RELOCATION.INPUT.LAT", "INPUT", "出生纬度", `${SRC}:1995`, "C2"),
    item(t, "HB.DESTINY.RELOCATION.INPUT.LON", "INPUT", "出生经度", `${SRC}:1995`, "C2"),
    item(t, "HB.DESTINY.RELOCATION.OUTPUT.CHART", "OUTPUT", "异地重定位盘（行星黄经不变，宫位/角点随地点）", `${SRC}:2016`, "C2"),
    item(t, "HB.DESTINY.RELOCATION.OUTPUT.RELOC_COORDS", "OUTPUT", "relocLat/relocLon 回显", `${SRC}:2002`, "C3"),
    item(t, "HB.DESTINY.RELOCATION.BRANCH.RELOC_NORTH", "BRANCH", "重定位到北纬", `${SRC}:2002`, "C2", "option=relocationTarget; value=north"),
    item(t, "HB.DESTINY.RELOCATION.BRANCH.RELOC_SOUTH", "BRANCH", "重定位到南纬", `${SRC}:2002`, "C2", "option=relocationTarget; value=south"),
  ];
  writeInventory(t, "西方重置盘（异地）", [SRC, SRV], items);
  writeContract(t, "西方重置盘（异地）", {
    ...BASE_INPUTS,
    relocationLatitude: { type: "number", precision: "C2", required: true },
    relocationLongitude: { type: "number", precision: "C2", required: true },
  }, [
    { id: "BR.RELOCATION.TARGET", option: "relocationTarget", values: ["north", "south"], precision: "C2", oracleCases: [] },
  ], {
    chart: { type: "object", precision: "C2" },
    relocLat: { type: "string", precision: "C3" },
    relocLon: { type: "string", precision: "C3" },
  });
}
