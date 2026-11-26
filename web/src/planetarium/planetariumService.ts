import SANYUAN_WALLS from "../data/sanyuanWalls.json";
import CONSTELLATION_LINES from "../data/constellationLines.json";
import CONSTELLATION_BOUNDS from "../data/constellationBounds.json";
import CHINESE_ASTERISMS from "../data/chineseAsterisms.json";
import { loadBsc5Catalog, type Bsc5Star } from "./bsc5Catalog";
import {
	fetchPlanetariumState as fetchRealPlanetariumState,
	type PlanetariumState as RealPlanetariumState,
} from "../platform/planetarium/planetariumState";

/**
 * 天文馆 3D 场景（Babylon）的数据装配。
 *
 * 口径（铁律，详见 platform/planetarium/planetariumState.ts）：
 *  - 行星/月亮/宫位/二十八宿/几何叠加层一律来自 Rust 真实端点（chart3d 瑞士星历 /
 *    命盘真实宫头 / 派生盘 fixedStarSu28 真实距星），不再有本地近似链；
 *  - 此前本文件内的「J2000 距星硬编码表」已删除（历元与全站宿度口径不一致的第二来源）；
 *  - 南北交点 / 北斗七星同样来自 chart3d 回包（bodies 的 North/South Node = Swiss SE_TRUE_NODE
 *    真交点；beidou 段 = Swiss swe_fixstar_ut 七星），缺段一律显式未取数，不造点；
 *  - 客户端随包资料（BSC5 8404 星表 / 星座线 / 三垣 / 星官）与本机文件一同装配。
 *  - 缺端点一律 fail-closed：bodies 为空 + meta.ephemerisNotice 显式未取数。
 */
export interface PlanetariumRequestParams {
	date: string;
	time: string;
	ad?: number;
	zone?: string;
	lat: number;
	lon: number;
	hsys?: number;
	zodiacal?: number;
	starLimit?: number;
	includeOverlays?: boolean;
	includeTraditions?: boolean;
	includeTrails?: number;
	includeRiseSet?: number;
	[key: string]: any;
}

/** 只在数据缺失时向用户说明哪些图层不可用。 */
export function buildEphemerisNotice(state: RealPlanetariumState): string {
	const missing: string[] = [];
	if (!state.sources.bodies.ok) missing.push("行星与月亮");
	if (!state.sources.nodes.ok) missing.push("南北交点");
	if (!state.sources.houses.ok) missing.push("宫位");
	if (!state.sources.su28.ok) missing.push("二十八宿");
	if (!state.sources.beidou.ok) missing.push("北斗七星");
	return missing.length ? `未取数图层：${missing.join("、")}。` : "";
}

export async function fetchPlanetariumState(
	values: PlanetariumRequestParams,
	_requestOptions?: RequestInit,
): Promise<any> {
	// 真实七图层状态：来源各自独立 fail-closed（见 platform/planetarium/planetariumState.ts）。
	const stateRequest = fetchRealPlanetariumState({
		date: String(values.date || "").replace(/\//g, "-"),
		time: String(values.time || "12:00:00"),
		zone: String(values.zone || "+08:00"),
		lat: Number(values.lat),
		lon: Number(values.lon),
		hsys: values.hsys === undefined ? undefined : Number(values.hsys),
	});

	// 恒星层使用原版 BSC5 星表（真实数据）；加载失败时保持空星表并显式返回错误，
	// 不以示意星表或固定星等冒充。
	const [realState, { stars: starCatalog, error: starCatalogError }] = await Promise.all([
		stateRequest,
		loadBsc5Catalog().then(stars => ({ stars, error: "" })).catch(error => ({
			stars: [] as Bsc5Star[], error: error instanceof Error ? error.message : String(error),
		})),
	]);

	const meta: Record<string, any> = {
		renderedCatalogCount: starCatalog.length,
		starCatalogSource: "astropy/bsc5-horosa.json",
		ephemerisSource: realState.sources.bodies.ok ? "chart3d (Swiss Ephemeris)" : "unavailable",
		ephemerisNotice: buildEphemerisNotice(realState),
	};
	if (starCatalogError) {
		meta.starCatalogError = starCatalogError;
	}

	return {
		observer: realState.observer,
		bodies: realState.bodies,
		overlays: realState.overlays,
		traditions: {
			sanyuan: SANYUAN_WALLS,
			su28: realState.traditions.su28,
			beidou: realState.traditions.beidou,
			chineseAsterisms: CHINESE_ASTERISMS,
		},
		constellations: {
			lines: CONSTELLATION_LINES,
			bounds: CONSTELLATION_BOUNDS,
		},
		stars: {
			catalog: starCatalog,
		},
		sky: realState.sky,
		sources: realState.sources,
		meta,
	};
}
