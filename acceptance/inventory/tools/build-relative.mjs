#!/usr/bin/env node
/**
 * Seed the behavior inventories for western relationship charts:
 * `synastry` (`/modern/relative` relative=2) and `composite` (relative=1).
 *
 * Run: node acceptance/inventory/tools/build-relative.mjs
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../..");
const OUT = path.join(ROOT, "acceptance/inventory/techniques");
const OWNER = "TBD";
const SRC = "astropy/astrostudy/modern";
const MODERN = "astropy/websrv/webmodernsrv.py:23";

function item(id, technique, aspect, description, sourceRef, precisionClass, notes = "") {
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
    owner: OWNER,
    oracleCaseIds: [],
    evidence: [],
    notes,
  };
}

function write(technique, displayName, sourceRoots, items) {
  const doc = {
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
    generatedBy: "acceptance/inventory/tools/build-relative.mjs",
    sourceRoots,
    items,
  };
  fs.writeFileSync(path.join(OUT, `${technique}.json`), JSON.stringify(doc, null, 2) + "\n", "utf8");
  console.log(`${technique}: ${items.length} items`);
}

// ── synastry ────────────────────────────────────────────────────────────────
{
  const t = "synastry";
  const src = `${SRC}/chartsynastry.py:9`;
  const items = [
    item("HB.DESTINY.SYNASTRY.INPUT.FIRST_PERSON", t, "INPUT", "内盘人物（日期/时间/时区/经纬度）", MODERN, "C3"),
    item("HB.DESTINY.SYNASTRY.INPUT.SECOND_PERSON", t, "INPUT", "外盘人物（secondDate/secondTime/secondZone/secondLatitude/secondLongitude）", MODERN, "C3"),
    item("HB.DESTINY.SYNASTRY.INPUT.HSYS", t, "INPUT", "分宫制（两侧共用）", MODERN, "C0"),
    item("HB.DESTINY.SYNASTRY.INPUT.ZODIACAL", t, "INPUT", "黄道口径（两侧共用）", MODERN, "C0"),
    item("HB.DESTINY.SYNASTRY.OUTPUT.INNER_CHART", t, "OUTPUT", "内盘 chart 26 键（含换轴/换对象后的富化字段）", src, "C2"),
    item("HB.DESTINY.SYNASTRY.OUTPUT.OUTER_CHART", t, "OUTPUT", "外盘 chart 26 键", src, "C2"),
    item("HB.DESTINY.SYNASTRY.OUTPUT.INNER_PARAMS", t, "OUTPUT", "内盘 params 回显", MODERN, "C3"),
    item("HB.DESTINY.SYNASTRY.OUTPUT.OUTER_PARAMS", t, "OUTPUT", "外盘 params 回显", MODERN, "C3"),
    item("HB.DESTINY.SYNASTRY.OUTPUT.ASPECTS", t, "OUTPUT", "两侧相位表（normal/immediate/sign）", src, "C2"),
    item("HB.DESTINY.SYNASTRY.OUTPUT.ORG_ANGLES", t, "OUTPUT", "构造期四轴快照 orgAngles（按黄经排序）", src, "C3"),
    item("HB.DESTINY.SYNASTRY.OUTPUT.RECEPTIONS", t, "OUTPUT", "接纳/互容/赤纬平行", src, "C3"),
    item("HB.DESTINY.SYNASTRY.BRANCH.HSYS.PLACIDUS", t, "BRANCH", "Placidus 分宫两侧共用", MODERN, "C2", "option=hsys; value=3"),
    item("HB.DESTINY.SYNASTRY.BRANCH.HSYS.WHOLE_SIGN", t, "BRANCH", "整宫制基线", MODERN, "C2", "option=hsys; value=0"),
    item("HB.DESTINY.SYNASTRY.BRANCH.ZODIACAL.SIDEREAL", t, "BRANCH", "恒星黄道两侧共用", MODERN, "C2", "option=zodiacal; value=1"),
    item("HB.DESTINY.SYNASTRY.BRANCH.SECOND_LAT.SOUTH", t, "BRANCH", "外盘南纬", MODERN, "C2", "option=secondLatHemisphere; value=south"),
    item("HB.DESTINY.SYNASTRY.BRANCH.SECOND_LAT.NORTH", t, "BRANCH", "外盘北纬基线", MODERN, "C2", "option=secondLatHemisphere; value=north"),
  ];
  write(t, "西洋合盘（比较盘）", [src, MODERN], items);
}

// ── composite ───────────────────────────────────────────────────────────────
{
  const t = "composite";
  const src = `${SRC}/chartcomposite.py:5`;
  const items = [
    item("HB.DESTINY.COMPOSITE.INPUT.FIRST_PERSON", t, "INPUT", "内盘人物（日期/时间/时区/经纬度）", MODERN, "C3"),
    item("HB.DESTINY.COMPOSITE.INPUT.SECOND_PERSON", t, "INPUT", "外盘人物（second* 五键）", MODERN, "C3"),
    item("HB.DESTINY.COMPOSITE.INPUT.HSYS", t, "INPUT", "分宫制（组合盘强制整宫，入参仅进缓存/回显）", MODERN, "C0"),
    item("HB.DESTINY.COMPOSITE.OUTPUT.CHART", t, "OUTPUT", "组合盘 chart 26 键（中点对象+整宫宫位）", src, "C2"),
    item("HB.DESTINY.COMPOSITE.OUTPUT.PARAMS", t, "OUTPUT", "params 回显", MODERN, "C3"),
    item("HB.DESTINY.COMPOSITE.OUTPUT.ASPECTS", t, "OUTPUT", "相位表（normal/immediate/sign）", src, "C2"),
    item("HB.DESTINY.COMPOSITE.OUTPUT.HOUSES", t, "OUTPUT", "整宫宫头（house1lon=floor(asc/30)*30，每宫 30°）", src, "C2"),
    item("HB.DESTINY.COMPOSITE.OUTPUT.LOTS", t, "OUTPUT", "阿拉伯点", src, "C2"),
    item("HB.DESTINY.COMPOSITE.BRANCH.HSYS.WHOLE_SIGN", t, "BRANCH", "整宫基线（组合盘恒整宫）", MODERN, "C2", "option=hsys; value=0"),
    item("HB.DESTINY.COMPOSITE.BRANCH.HSYS.PLACIDUS_IGNORED", t, "BRANCH", "请求 Placidus 仍按整宫（参考侧强制 hsys=0）", MODERN, "C2", "option=hsys; value=3"),
    item("HB.DESTINY.COMPOSITE.BRANCH.SECOND_LAT.SOUTH", t, "BRANCH", "外盘南纬", MODERN, "C2", "option=secondLatHemisphere; value=south"),
    item("HB.DESTINY.COMPOSITE.BRANCH.SECOND_LAT.NORTH", t, "BRANCH", "外盘北纬基线", MODERN, "C2", "option=secondLatHemisphere; value=north"),
  ];
  write(t, "西洋组合盘（中点盘）", [src, MODERN], items);
}
