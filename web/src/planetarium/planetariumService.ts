import SANYUAN_WALLS from "../data/sanyuanWalls.json";
import CONSTELLATION_LINES from "../data/constellationLines.json";
import CONSTELLATION_BOUNDS from "../data/constellationBounds.json";
import CHINESE_ASTERISMS from "../data/chineseAsterisms.json";
import { loadBsc5Catalog, type Bsc5Star } from "./bsc5Catalog";
import { invokeUniversalBackendRpc } from "../platform/tauriBridge";
import {
	fetchPlanetariumState as fetchRealPlanetariumState,
	type PlanetariumState as RealPlanetariumState,
} from "../platform/planetarium/planetariumState";
import type {
	PlanetariumMeta,
	PlanetariumRequestParams,
	PlanetariumSceneData,
} from "./planetariumTypes";

export type { PlanetariumRequestParams };

/**
 * 天文馆 3D 场景（Babylon）的数据装配。
 *
 * 口径（详见 platform/planetarium/planetariumState.ts）：
 *  - 行星/月亮/宫位/二十八宿/几何叠加层一律来自真实星历与盘面计算；
 *  - 南北交点 / 北斗七星来自 chart3d 回包，缺失时显式标记缺失来源；
 *  - 升落和行星轨迹按需从 planetarium/state 获取；恒星等随包资料在本地装配。
 */

/** 只在数据缺失时向用户说明哪些图层不可用。 */
export function buildEphemerisNotice(state: RealPlanetariumState): string {
	const missing: string[] = [];
	if (!state.sources.bodies.ok) missing.push("行星与月亮");
	if (!state.sources.nodes.ok) missing.push("南北交点");
	if (!state.sources.houses.ok) missing.push("宫位");
	if (!state.sources.su28.ok) missing.push("二十八宿");
	if (!state.sources.beidou.ok) missing.push("北斗七星");
	return missing.length ? `暂缺数据图层：${missing.join("、")}。` : "";
}

interface PlanetariumDetails {
	events?: {
		riseSet: Record<string, Record<"rise" | "transit" | "set", { time: string; jd: number; hour: number; iso: string } | null>>;
		fields: string[];
		timeIsLocal: boolean;
		note?: string;
	};
	trails?: Array<{ id: string; name: string; points: Array<{
		offsetDays: number; ra: number; decl: number; lon: number; lonspeed: number; retrograde: boolean;
	}> }>;
	trailMeta?: { frame: string; coords: string[]; centerJd: number; note?: string };
}

let latestRiseSet: { observationKey: string; events: NonNullable<PlanetariumDetails["events"]> } | undefined;

async function fetchPlanetariumDetails(values: PlanetariumRequestParams, signal?: AbortSignal): Promise<PlanetariumDetails> {
	const { includeRiseSet, includeTrails, ...observer } = values;
	if ((!includeRiseSet && !includeTrails) || signal?.aborted) return {};
	// Rise/set starts at local midnight. Time-of-day only affects trail geometry.
	const observationKey = JSON.stringify([String(observer.date || "").replace(/\//g, "-"),
		observer.ad ?? 1, observer.zone, observer.lat, observer.lon]);
	const cachedEvents = includeRiseSet && latestRiseSet?.observationKey === observationKey ? latestRiseSet.events : undefined;
	const needsEvents = Boolean(includeRiseSet && !cachedEvents);
	// First-frame and playback calibration requests have the same lightweight shape.
	// Full scene requests refresh trails; calibration only merges bodies, sky and events.
	const lightweight = observer.starLimit === 0 && observer.includeOverlays === false && observer.includeTraditions === false;
	const needsTrails = Boolean(includeTrails && !lightweight);
	const details: PlanetariumDetails = cachedEvents ? { events: cachedEvents } : {};
	if (!needsEvents && !needsTrails) return details;

	try {
		const response = await invokeUniversalBackendRpc<{ ResultCode: number; Result: PlanetariumDetails }>("planetarium/state", {
			...observer,
			starLimit: 0, includeOverlays: false, includeTraditions: false,
			...(needsEvents && { includeRiseSet: 1 }),
			...(needsTrails && { includeTrails: 1 }),
		}, { signal });
		if (response.ResultCode !== 0 || !response.Result || signal?.aborted) return details;
		const { events, trails, trailMeta } = response.Result;
		if (needsEvents && events?.timeIsLocal === true && events.riseSet) {
			details.events = events;
			latestRiseSet = { observationKey, events };
		}
		if (needsTrails && Array.isArray(trails) && trailMeta?.frame === "equatorial-of-date") {
			details.trails = trails;
			details.trailMeta = trailMeta;
		}
	} catch {
		// The 3D ephemeris and local star catalog remain usable if optional data is unavailable.
	}
	return details;
}

export interface PlanetariumFetchedState extends PlanetariumSceneData {
	observer: RealPlanetariumState["observer"];
	bodies: RealPlanetariumState["bodies"];
	overlays: RealPlanetariumState["overlays"];
	traditions: {
		sanyuan: typeof SANYUAN_WALLS;
		su28: RealPlanetariumState["traditions"]["su28"];
		beidou: RealPlanetariumState["traditions"]["beidou"];
		chineseAsterisms: typeof CHINESE_ASTERISMS;
	};
	constellations: {
		lines: typeof CONSTELLATION_LINES;
		bounds: typeof CONSTELLATION_BOUNDS;
	};
	stars: { catalog: Bsc5Star[] };
	sky: RealPlanetariumState["sky"];
	sources: RealPlanetariumState["sources"];
	meta: PlanetariumMeta;
}

export async function fetchPlanetariumState(
	values: PlanetariumRequestParams,
	requestOptions?: RequestInit,
): Promise<PlanetariumFetchedState> {
	const stateRequest = fetchRealPlanetariumState({
		date: String(values.date || "").replace(/\//g, "-"),
		time: String(values.time || "12:00:00"),
		zone: String(values.zone || "+08:00"),
		lat: Number(values.lat),
		lon: Number(values.lon),
		hsys: values.hsys === undefined ? undefined : Number(values.hsys),
	});

	const [realState, { stars: starCatalog, error: starCatalogError }, details] = await Promise.all([
		stateRequest,
		loadBsc5Catalog().then(stars => ({ stars, error: "" })).catch(error => ({
			stars: [] as Bsc5Star[], error: error instanceof Error ? error.message : String(error),
		})),
		fetchPlanetariumDetails(values, requestOptions?.signal ?? undefined),
	]);

	const meta: PlanetariumMeta = {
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
		...details,
	};
}
