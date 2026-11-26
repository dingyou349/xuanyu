/**
 * 天文馆（planetarium）平台入口：原版逐字随包件 + 七图层注册表 + 真实状态装配 + AI 快照。
 *
 * 随包件（生成器 scripts/generate-planetarium-oracle.cjs，还原校验
 * tests/planetarium-original-source-parity.test.ts）：
 *  - planetariumProjection.js  原版 components/planetarium/planetariumProjection.js 整文件逐字（0 归一化）
 *  - planetariumStarNames.js  原版 planetariumStarNames.js 整文件逐字（0 归一化）
 *  - planetariumStarSearch.js 原版 planetariumStarSearch.js 整文件逐字（1 处 import 路径归一化）
 *  - planetariumLayers.js     原版 PlanetariumBabylon.js 的七图层逻辑逐字提取
 *    （常量/纯函数/图层构形方法；归一化仅限可逆改写：类方法→函数(host 承接 this)、
 *      BABYLON.Color3/Vector3→纯数组/对象、this./BABYLON.→host.）
 *
 * 数据口径：行星/月= Rust chart3d（瑞士星历）；宫位= Rust 命盘（真实宫头）；
 * 宿区间= Rust 派生盘 fixedStarSu28（真实距星）；北斗= Rust 无生产者 → 显式未取数。
 */
import * as Projection from "./planetariumProjection.js";
import * as StarNames from "./planetariumStarNames.js";
import * as StarSearch from "./planetariumStarSearch.js";
import * as Layers from "./planetariumLayers.js";

export const MODULES = { Projection, StarNames, StarSearch, Layers };

export * from "./sevenLayers";
export * from "./planetariumState";
export * from "./snapshot";

export {
	createLayerHost,
	attachLayerMethods,
	snapshotLayerRecord,
	resetLayerRecord,
	createBabylonStub,
	Color3,
	Vector3,
} from "./layerHost.js";

// —— 常用投影/图层函数直出（vendored 逐字件） ——
export const {
	eclipticToEquatorial,
	equatorialToHorizontal,
	galacticToEquatorial,
	projectedEquatorialItem,
	meanObliquityDeg,
	localSiderealDeg,
	hourAngleDeg,
	riseTransitSet,
	sunEclipticLongitude,
	precessJ2000ToDate,
	precessionMatrixJ2000ToDate,
	applyPrecessionMatrixInto,
	isJ2000Item,
	gmstDegrees,
	apparentSiderealDegrees,
	atmosphericRefractionDeg,
	normalizeDegrees,
	degToRad,
	radToDeg,
	clamp,
} = Projection;

export const { STAR_PROPER_NAMES } = StarNames;

export const {
	nearestPointToRay,
	buildStarIndex,
	findStarByName,
	starProperName,
	starDisplayLabel,
	suggestStars,
	angleBetweenDeg,
} = StarSearch;

export const {
	DEFAULT_LAYERS,
	LAYER_GROUPS,
	PROFESSIONAL_LAYERS,
	SU28_SEQUENCE,
	SU28_PALACE_COLORS,
	BODY_LABELS,
	STAR_MAG_LIMIT_MIN,
	STAR_MAG_LIMIT_MAX,
	toSkyVector,
	circularMidpoint,
	su28SequenceIndex,
	su28DisplayName,
	houseDisplayName,
	preferredVisiblePoint,
	allAboveHorizon,
	shouldShowModeBoundItem,
	starLimitForMag,
	buildRequestParams,
	observerFromData,
	zodiacInfoForLon,
	houseForLon,
	layerAllowsMesh,
	magVisible,
	createLine,
	createShortRadialLine,
	createOverlayLines,
	createHouseLabels,
	createZodiacSectors,
	createSu28Sectors,
	createTraditionalLayer,
	PLANETARIUM_LAYER_BLOCKS,
} = Layers;
