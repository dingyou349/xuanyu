#!/usr/bin/env node
/**
 * Seed the v1 behavior inventory for western natal astrology (`kind=astrology`).
 *
 * Every item starts `unverified`; the Oracle recorder + differential harness
 * fill `oracleCaseIds` / `evidence`. Run: node acceptance/inventory/tools/build-astrology.mjs
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../..");
const OUT = path.join(ROOT, "acceptance/inventory/techniques/astrology.json");

const OWNER = "TBD";
const CONTRACT = "acceptance/contracts/astrology.contract.json";
const SRC = "astropy/astrostudy/perchart.py";

const items = [];
function add(id, aspect, description, sourceRef, precisionClass, extra = {}) {
  items.push({
    id,
    domain: "DESTINY",
    technique: "astrology",
    subTechnique: extra.subTechnique ?? null,
    tab: null,
    aspect,
    description,
    sourceRef,
    uiRef: extra.uiRef ?? null,
    contractRef: extra.contractRef ?? `${CONTRACT}#${aspect.toLowerCase()}`,
    precisionClass,
    status: "unverified",
    owner: OWNER,
    oracleCaseIds: [],
    evidence: [],
    notes: extra.notes ?? "",
  });
}

add("HB.DESTINY.ASTROLOGY.INPUT.DATE", "INPUT", "公历出生日期（含公元前/历法域）", `${SRC}:942`, "C3");
add("HB.DESTINY.ASTROLOGY.INPUT.TIME", "INPUT", "出生钟表时间（含 23 时晚子时域）", `${SRC}:942`, "C3");
add("HB.DESTINY.ASTROLOGY.INPUT.ZONE", "INPUT", "时区字符串（+HH:MM，含非整小时）", `${SRC}:942`, "C1");
add("HB.DESTINY.ASTROLOGY.INPUT.LAT", "INPUT", "纬度（度分字符串，N/S 半球符号）", `${SRC}:942`, "C2");
add("HB.DESTINY.ASTROLOGY.INPUT.LON", "INPUT", "经度（度分字符串，E/W 半球符号）", `${SRC}:942`, "C2");
add("HB.DESTINY.ASTROLOGY.INPUT.HSYS", "INPUT", "分宫制编号（0..24，越界回落整宫）", `${SRC}:227`, "C3");
add("HB.DESTINY.ASTROLOGY.INPUT.ZODIACAL", "INPUT", "黄道口径（0 回归 / 1 恒星）", `${SRC}:1068`, "C3");

add("HB.DESTINY.ASTROLOGY.OUTPUT.PLANETS", "OUTPUT", "行星黄经/纬度/赤经赤纬/速度/宫位", `${SRC}:1144`, "C2");
add("HB.DESTINY.ASTROLOGY.OUTPUT.HOUSES", "OUTPUT", "十二宫宫头与宫主", `${SRC}:227`, "C2");
add("HB.DESTINY.ASTROLOGY.OUTPUT.ASPECTS_NORMAL", "OUTPUT", "常规相位表（含 orb / 应用分离）", `${SRC}:330`, "C2");
add("HB.DESTINY.ASTROLOGY.OUTPUT.ASPECTS_IMMEDIATE", "OUTPUT", "入相位/出相位即时相位表", `${SRC}:330`, "C2");
add("HB.DESTINY.ASTROLOGY.OUTPUT.ASPECTS_SIGN", "OUTPUT", "星座相位（sign aspect）表", `${SRC}:330`, "C3");
add("HB.DESTINY.ASTROLOGY.OUTPUT.LOTS", "OUTPUT", "阿拉伯点（福点/精神点等）", `${SRC}:255`, "C2");
add("HB.DESTINY.ASTROLOGY.OUTPUT.RECEPTIONS", "OUTPUT", "接纳关系", `${SRC}:330`, "C3");
add("HB.DESTINY.ASTROLOGY.OUTPUT.MUTUALS", "OUTPUT", "互容关系", `${SRC}:330`, "C3");
add("HB.DESTINY.ASTROLOGY.OUTPUT.DECL_PARALLEL", "OUTPUT", "赤纬平行/反平行", `${SRC}:330`, "C2");
add("HB.DESTINY.ASTROLOGY.OUTPUT.SURROUND", "OUTPUT", "围攻/围困（行星/宫位/贝西格门特）", `${SRC}:330`, "C3");
add("HB.DESTINY.ASTROLOGY.OUTPUT.PARAMS_ECHO", "OUTPUT", "响应 params 口径回显（birth/lat/lon/hsys/zodiacal/pd*）", `${SRC}:305`, "C3");

add("HB.DESTINY.ASTROLOGY.BRANCH.HSYS.WHOLE_SIGN", "BRANCH", "整宫制（hsys=0）", `${SRC}:228`, "C2", { notes: "option=hsys; value=0" });
add("HB.DESTINY.ASTROLOGY.BRANCH.HSYS.ALCABITIUS", "BRANCH", "Alcabitius（hsys=1）", `${SRC}:229`, "C2", { notes: "option=hsys; value=1" });
add("HB.DESTINY.ASTROLOGY.BRANCH.HSYS.PLACIDUS", "BRANCH", "Placidus（hsys=3）", `${SRC}:231`, "C2", { notes: "option=hsys; value=3" });
add("HB.DESTINY.ASTROLOGY.BRANCH.HSYS.KOCH", "BRANCH", "Koch（hsys=4）", `${SRC}:232`, "C2", { notes: "option=hsys; value=4" });
add("HB.DESTINY.ASTROLOGY.BRANCH.HSYS.EQUAL", "BRANCH", "等宫制（hsys=11）", `${SRC}:239`, "C2", { notes: "option=hsys; value=11" });
add("HB.DESTINY.ASTROLOGY.BRANCH.ZODIACAL.TROPICAL", "BRANCH", "回归黄道（zodiacal=0）", `${SRC}:1068`, "C2", { notes: "option=zodiacal; value=0" });
add("HB.DESTINY.ASTROLOGY.BRANCH.ZODIACAL.SIDEREAL", "BRANCH", "恒星黄道（zodiacal=1）", `${SRC}:1069`, "C2", { notes: "option=zodiacal; value=1" });
add("HB.DESTINY.ASTROLOGY.BRANCH.LAT.NORTH", "BRANCH", "北纬出生（lat 含 n）", `${SRC}:942`, "C2", { notes: "option=latHemisphere; value=north" });
add("HB.DESTINY.ASTROLOGY.BRANCH.LAT.SOUTH", "BRANCH", "南纬出生（lat 含 s）", `${SRC}:942`, "C2", { notes: "option=latHemisphere; value=south" });
add("HB.DESTINY.ASTROLOGY.BRANCH.LON.EAST", "BRANCH", "东经出生（lon 含 e）", `${SRC}:942`, "C2", { notes: "option=lonHemisphere; value=east" });
add("HB.DESTINY.ASTROLOGY.BRANCH.LON.WEST", "BRANCH", "西经出生（lon 含 w）", `${SRC}:942`, "C2", { notes: "option=lonHemisphere; value=west" });
add("HB.DESTINY.ASTROLOGY.BRANCH.TIME.NOON", "BRANCH", "12:00 正午出生", `${SRC}:942`, "C3", { notes: "option=timeBucket; value=noon" });
add("HB.DESTINY.ASTROLOGY.BRANCH.TIME.MIDNIGHT", "BRANCH", "00:00 子夜出生", `${SRC}:942`, "C3", { notes: "option=timeBucket; value=midnight" });
add("HB.DESTINY.ASTROLOGY.BRANCH.TIME.LATE_ZI", "BRANCH", "23:30 晚子时出生", `${SRC}:942`, "C3", { notes: "option=timeBucket; value=late_zi" });

add("HB.DESTINY.ASTROLOGY.ERROR.INVALID_DATE", "ERROR", "畸形日期（NaN/空）返回 err=invalid_date", "astropy/websrv/webchartsrv.py:277", "C6");
add("HB.DESTINY.ASTROLOGY.ERROR.INVALID_GEO", "ERROR", "非法经纬度返回校验错误", "astropy/websrv/webchartsrv.py:280", "C6");

const doc = {
  schemaVersion: 1,
  technique: "astrology",
  displayName: "西方本命占星",
  oracleTarget: {
    product: "Horosa Windows",
    version: "3.11.x (freeze exact build before recording)",
    environment: "Horosa Windows 3.11.x runtime snapshot (to be frozen)",
    oraclePackId: null,
  },
  generatedAt: new Date().toISOString(),
  generatedBy: "acceptance/inventory/tools/build-astrology.mjs",
  sourceRoots: ["astropy/astrostudy/perchart.py", "astropy/websrv/webchartsrv.py"],
  items,
};

fs.writeFileSync(OUT, JSON.stringify(doc, null, 2) + "\n", "utf8");
console.log(`astrology: ${items.length} items -> ${path.relative(ROOT, OUT)}`);
