/**
 * 天文馆「七个默认开图层」注册表（horizon / equator / ecliptic / zodiacSectors /
 * houses / su28Sectors / beidou）。
 *
 * 台账事实（docs/parity/2026-10-17-parity-recheck-all-menus.md §总览 21）：
 * 原版默认开、而移动端此前**无数据**的正是这七层 —— 它们的真实数据来自原版后端
 * `/planetarium/state` 的 `overlays.horizon|meridian|equator|ecliptic|zodiac|houses`
 * 与 `traditions.su28|beidou`（webplanetariumsrv.py:548-611 / 866-870），
 * 移动端 service 只返回过 bodies/traditions(部分)/stars，故七层全空。
 *
 * 本模块只登记「层键 / 中文名 / 出厂开关 / 数据来源 / 缺数据原因」，
 * 开关出厂值直接取自 vendored planetariumLayers.js 的 DEFAULT_LAYERS（原版逐字），
 * 中文名取自原版 LAYER_GROUPS 的 chips。几何一律走 vendored 图层代码（不得近似）。
 */
import { DEFAULT_LAYERS, LAYER_GROUPS } from "./planetariumLayers.js";

export type SevenLayerKey =
	| "horizon"
	| "equator"
	| "ecliptic"
	| "zodiacSectors"
	| "houses"
	| "su28Sectors"
	| "beidou";

export type SevenLayerSourceKind = "geometry" | "epoch" | "chart" | "motion" | "backend-only";

export interface SevenLayerDefinition {
	key: SevenLayerKey;
	/** 原版 LAYER_GROUPS chips 的中文名（逐字） */
	cn: string;
	/** 原版 DEFAULT_LAYERS 出厂开关（逐字取自 vendored 模块） */
	defaultOn: boolean;
	sourceKind: SevenLayerSourceKind;
	/** 原版数据字段（/planetarium/state 契约） */
	originalField: string;
	/** 移动端真实数据来源（Rust 端点或几何定义） */
	mobileSource: string;
	/** 缺数据时的显式提示（fail-closed，不得近似） */
	missingHint: string;
}

function chipLabel(key: string): string {
	for (const group of LAYER_GROUPS as any[]) {
		for (const chip of group.chips || []) {
			if (chip[0] === key) return chip[1];
		}
	}
	throw new Error(`LAYER_GROUPS 缺少图层 ${key}`);
}

function defaultOn(key: string): boolean {
	if (!(key in (DEFAULT_LAYERS as any))) throw new Error(`DEFAULT_LAYERS 缺少图层 ${key}`);
	return !!(DEFAULT_LAYERS as any)[key];
}

export const SEVEN_LAYER_DEFINITIONS: SevenLayerDefinition[] = [
	{
		key: "horizon",
		cn: chipLabel("horizon"),
		defaultOn: defaultOn("horizon"),
		sourceKind: "geometry",
		originalField: "overlays.horizon.points / overlays.meridian.points",
		mobileSource: "恒定球面几何（高度 0° 圈 + 方位 180° 子午圈，_build_overlays 同常量）",
		missingHint: "",
	},
	{
		key: "equator",
		cn: chipLabel("equator"),
		defaultOn: defaultOn("equator"),
		sourceKind: "geometry",
		originalField: "overlays.equator.points",
		mobileSource: "赤纬 0° 大圆（ra 每 5° 采样）+ vendored 投影（planetariumProjection.js）",
		missingHint: "",
	},
	{
		key: "ecliptic",
		cn: chipLabel("ecliptic"),
		defaultOn: defaultOn("ecliptic"),
		sourceKind: "geometry",
		originalField: "overlays.ecliptic.points",
		mobileSource: "黄道大圆（黄纬 0°、黄经每 2° 采样）+ vendored 投影",
		missingHint: "",
	},
	{
		key: "zodiacSectors",
		cn: chipLabel("zodiacSectors"),
		defaultOn: defaultOn("zodiacSectors"),
		sourceKind: "geometry",
		originalField: "overlays.zodiac[12]（points + startLon/endLon + label）",
		mobileSource: "黄经 30° 分带（12 段、每段 2° 采样）+ vendored 投影",
		missingHint: "",
	},
	{
		key: "houses",
		cn: chipLabel("houses"),
		defaultOn: defaultOn("houses"),
		sourceKind: "chart",
		originalField: "overlays.houses[12]（真实宫头 lon + 地平坐标）",
		mobileSource: "Rust calculate_chart kind=astrology（瑞士星历真实宫头 cusps）",
		missingHint: "未取数：宫位需要真实宫头（Rust 命盘端点 astrology）；后端未提供时不以均分宫代替。",
	},
	{
		key: "su28Sectors",
		cn: chipLabel("su28Sectors"),
		defaultOn: defaultOn("su28Sectors"),
		sourceKind: "chart",
		originalField: "traditions.su28[28]（type==='Fixed Star' 的 ra/decl 排序分区间）",
		mobileSource: "Rust astro_predictive_native 派生盘 chart.fixedStarSu28（真实距星，Swiss fixstar_ut）",
		missingHint: "未取数：宿区间需要 28 真实距星（Rust 派生盘端点）；不以固定宿度表代替。",
	},
	{
		key: "beidou",
		cn: chipLabel("beidou"),
		defaultOn: defaultOn("beidou"),
		sourceKind: "chart",
		originalField: "traditions.beidou[7]（PerChart.getBeiDou）",
		mobileSource: "Rust chart3d 回包 beidou 段（Swiss swe_fixstar_ut，LIST_BEIDOU 七星真实恒星位置）",
		missingHint: "未取数：北斗七星需原生 chart3d（Swiss fixstar_ut，getBeiDou 口径）；缺数据时不以星表近似代替。",
	},
];

export const SEVEN_LAYER_KEYS: SevenLayerKey[] = SEVEN_LAYER_DEFINITIONS.map((layer) => layer.key);

export function sevenLayerDefinition(key: SevenLayerKey): SevenLayerDefinition {
	const found = SEVEN_LAYER_DEFINITIONS.find((layer) => layer.key === key);
	if (!found) throw new Error(`未知七图层 ${key}`);
	return found;
}

export interface SevenLayerStatus {
	key: SevenLayerKey;
	on: boolean;
	status: "ready" | "missing";
	/** 缺数据时的显式提示；ready 时为空串 */
	hint: string;
	/** 已绘制的几何元素计数（缺数据为 0） */
	count: number;
}

export interface SevenLayerCounts {
	horizon: number;
	equator: number;
	ecliptic: number;
	zodiacSectors: number;
	houses: number;
	su28Sectors: number;
	beidou: number;
}

/** 由图层开关 + 真实数据计数推导七层状态（缺数据一律显式 missing，不静默）。 */
export function sevenLayerStatuses(
	layers: Record<string, boolean>,
	counts: Partial<SevenLayerCounts>,
): SevenLayerStatus[] {
	return SEVEN_LAYER_DEFINITIONS.map((definition) => {
		const on = layers[definition.key] !== false;
		const count = Number(counts[definition.key] || 0);
		const ready = count > 0;
		return {
			key: definition.key,
			on,
			status: ready ? "ready" : "missing",
			hint: ready ? "" : definition.missingHint || `未取数：${definition.cn} 无数据。`,
			count: ready ? count : 0,
		};
	});
}
