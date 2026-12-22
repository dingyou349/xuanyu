/**
 * 三式合一（sanshi）· 平台入口。
 *
 * 内容分三层（详见各文件头）：
 *  1. 逐字随包（原版悬停即原版字节）：
 *     · sanshiUnitedCore.js     —— components/sanshi/SanShiUnitedMain.js 纯逻辑区（行 144-2010）逐字切片：
 *                                  三式口径常量（QIMEN_OPTIONS / 外圈·六壬环布局表）、六壬层（天地盘/四课/三传）、
 *                                  外圈星宫分布、旬/虚实/神煞、合参快照 buildSanShiUnitedSnapshotText、六壬流派覆盖；
 *     · sanshiSnapshotSections.js —— 快照段单与段解析（整文件逐字节复制）；
 *     · liuRengSnapshotSlice.js —— LiuRengMain.js 六壬断卦层快照与换将/起课/涉害纯函数区段切片；
 *     · taiyiSnapshotSlice.js   —— TaiYiCalc.js 太乙动态派生段文本切片；
 *     · sanShiZiWeiSihuaSlice.js / ziWeiHelperSlice.js / zwConstSihuaSlice.js / ziweiSchools.js
 *                               —— 紫微四化快照行与其四化表依赖链（未取数则不产段）；
 *     · astroHelper.js / planetHouseInfo.js / core/TaiYiCore.js —— 星占度分拆解、星曜宫位标注、太乙 core 再导出。
 *     来源 sha256 与「剥头（含 import 前置）→ 正文逐字节比对」校验见
 *     web/tests/sanshi-original-source-parity.test.ts；金标 fixture 由 scripts/generate-sanshi-oracle.cjs 生成。
 *  2. compute.ts —— 移动端端到端入口（非原版代码，只搬运真数据，不造数；缺数据显式未取数）。
 *  3. 既有三式引擎（奇门 platform/qimen、六壬 platform/liureng、太乙 platform/taiyi）只读复用，不改不复制。
 *
 * 注：vendored 文件是 .js（tsconfig allowJs=false + `declare module "*.js"`），故此处**逐名**具名再导出
 * （通配 `export * from './x.js'` 在环境通配模块下不产生具名导出）。
 */
export {
	QIMEN_OPTIONS,
	OUTER_RING_LAYOUT,
	WEAK_SOLID_POS,
	LIURENG_RING_LAYOUT,
	QIMEN_RING_POSITIONS,
	QIMEN_CORNER_PALACES,
	SANSHI_PAGE_SETTINGS,
	clamp,
	safe,
	shortTianJiang,
	splitGanZhi,
	getGanzhiParts,
	fmtDirect,
	fmtSolar,
	fmtLunar,
	extractIsDiurnalFromChartWrap,
	getChartYue,
	getOuterChartKey,
	pickSanshiLiurengCastOpts,
	buildSanshiLiuRengCastOverride,
	buildLiuRengLayout,
	buildLrNongli,
	buildKeData,
	buildSanChuan,
	buildSanshiWeakSolid,
	computeSanshiXun,
	buildOuterData,
	buildSanshiPalaceSections,
	buildShenShaMap,
	buildSanShiUnitedSnapshotText,
	getOuterLabelLayout,
	getOuterStarsLayout,
	padOuterStarsRow,
	buildPillarFromPan,
	toQimenMeaningTip,
	buildOuterHouseMeaningTip,
	buildOuterBranchMeaningTip,
	buildOuterStarMeaningTip,
} from "./sanshiUnitedCore.js";
export {
	parseSnapshotSections,
	SANSHI_TAIYI_SECTION_TITLES,
	SANSHI_QIMEN_EXTRA_SECTIONS,
	SANSHI_LIURENG_DUANGUA_SECTIONS,
} from "./sanshiSnapshotSections.js";
export { buildLiuRengSnapshotText, getYueJiangByMethod, buildLiuRengCastOverride } from "./liuRengSnapshotSlice.js";
export { buildTaiyiSnapshotText, taiyiCalibreLines, TIME_BASIS_OPTIONS } from "./taiyiSnapshotSlice.js";
export { buildSanShiZiweiSihuaSnapshotLines } from "./sanShiZiWeiSihuaSlice.js";
export { getLayerSihua } from "./ziWeiHelperSlice.js";
export { appendPlanetHouseInfo } from "./planetHouseInfo.js";
export { splitDegree } from "./astroHelper.js";
export { TAIYI_STYLE_OPTIONS, TAIYI_ACCUM_OPTIONS, TAIYI_YEAR_BOUND_OPTIONS, TAIYI_DAY_CONST_OPTIONS, buildTaiyiSnapshotLines } from "./core/TaiYiCore.js";
export * from "./compute";
