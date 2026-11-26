/**
 * 占星地图 / ACG（astrocartography）公共入口。
 *
 * 随包内容（逐字，见 web/tests/acg-original-source-parity.test.ts 的 sha256 复核）：
 *   · AstroAcg.jsx / AcgD3Map.jsx / AcgCompassDial.jsx / AcgPointPanel.jsx / AcgReferencePanel.jsx /
 *     AstroLinesSelector.jsx —— 原版 components/acg/*（含 JSX → 扩展名 .jsx，正文逐字节不变）
 *   · AcgHelper.js / interpretations.zh.js —— 原版线选集与解读文案
 *   · acgSnapshot.js / zoomDomain.js / chartDrawGuard.js / appearance.js / safeStorage.js /
 *     pageSettingsStore.js —— 原版 utils/*
 *   · world.geo.json —— 原版世界底图，逐字节随包
 *   · astroHelper.js —— 原版 AstroHelper 两个经纬换算函数的逐字提取
 *   · 其余 *.jsx/*.js 为**移动端 shim**（xq-ui / antd / moment / request / constants / perfMark /
 *     dateTimeInfo / timezone），逐条在 fixture meta.shims 登记，不冒充原版副本
 *
 * 【线数据】ACG 行星线由后端 /location/acg（Python astrostudy/acg/ACGraph.py + Swiss Ephemeris）计算；
 *   本仓未移植该引擎 → 面板 fail-closed 显式「未取数」（acgPanelModel 的 ACG_BACKEND_NOTE）。
 */
export { default as AcgD3Map, STYLES, acgColors } from "./AcgD3Map.jsx";
export { default as AstroAcg, ACG_PAGE_SETTINGS, resolveRelZone } from "./AstroAcg.jsx";
export { default as AcgCompassDial } from "./AcgCompassDial.jsx";
export { default as AcgPointPanel } from "./AcgPointPanel.jsx";
export { default as AcgReferencePanel } from "./AcgReferencePanel.jsx";
export { default as AstroLinesSelector } from "./AstroLinesSelector.jsx";
export { AstroLines, AsteroidLines, Angles, getAllLines, getAsteroidLines, hasAsteroidLine } from "./AcgHelper.js";
export {
  getInterp, planetAngle, lsDirection, paranStage, starMeaning, sensitiveMeaning, zoneMeaning,
  PLANET_THEME, ANGLE_THEME, ANGLE_NAME, PLANET_ANGLE, LS_DIRECTION, PARAN_STAGE, STAR_MEANING,
  ANGLE_EXTRA, SENSITIVE_MEANING, SPECIAL_MEANING, ZONE_MEANING,
} from "./interpretations.zh.js";
export { setAcgSnapshot, clearAcgSnapshot, buildAcgSectionText } from "./acgSnapshot.js";

export {
  ACG_ROUTE, ACG_POINT_ROUTE, ACG_BACKEND_NOTE, ACG_POINT_NOTE,
  ACG_ANGLE_ORDER, ACG_ANGLE_CONST, ACG_ANGLE_CN, ACG_PLANET_CN,
  isRealAcgData, findAcgData, isRealAcgPointReport, findAcgPointReport,
  acgMissingInputs, acgRequestParams, acgLineRows, acgAnchorPoint,
  fmtAcgLon, fmtAcgLat,
} from "./acgPanelModel";
export type {
  AcgAngle, AcgData, AcgLinePoint, AcgLineRow, AcgPanelInput, AcgPlanetData, AcgPointHit, AcgPointReport,
} from "./acgPanelModel";
