/**
 * 天文馆真实状态装配（七图层 + 真实行星星历）。
 * 拆出球面几何与投影至 planetariumProjectionState.ts（零 explicit any）。
 */
import { starLimitForMag } from "./planetariumLayers.js";
import { calculateChartNative, invokeRustBackend, invokeUniversalBackendRpc, isTauri } from "../tauriBridge";
import {
	buildOverlayGeometry,
	nodeTypeLabel,
	originalRequestParams,
	planetariumBeidou,
	planetariumNodes,
	projectBeidou,
	projectHouseCusps,
	projectRealBodies,
	projectSu28,
	type FetchPlanetariumStateOptions,
	type ObservationRequest,
	type PlanetariumBeidou,
	type PlanetariumBody,
	type PlanetariumHouseOverlay,
	type PlanetariumNodes,
	type PlanetariumOverlayPoint,
	type PlanetariumRpc,
	type PlanetariumSourceStatus,
	type PlanetariumStarPoint,
	type PlanetariumState,
	type PlanetariumZodiacOverlay,
	type UnknownRecord,
} from "./planetariumProjectionState";

export {
	buildOverlayGeometry,
	nodeTypeLabel,
	originalRequestParams,
	planetariumBeidou,
	planetariumNodes,
	projectBeidou,
	projectRealBodies,
	type FetchPlanetariumStateOptions,
	type ObservationRequest,
	type PlanetariumBeidou,
	type PlanetariumBody,
	type PlanetariumHouseOverlay,
	type PlanetariumNodes,
	type PlanetariumOverlayPoint,
	type PlanetariumRpc,
	type PlanetariumSourceStatus,
	type PlanetariumStarPoint,
	type PlanetariumState,
	type PlanetariumZodiacOverlay,
};

function asRecord(value: unknown): UnknownRecord | null {
	return value && typeof value === "object" && !Array.isArray(value) ? (value as UnknownRecord) : null;
}

/** universal_backend_rpc 信封解包：{ ResultCode, Result } → Result（非 0 显式抛错）。 */
function unwrapUniversalEnvelope<T = unknown>(res: unknown, endpoint: string): T {
	const rec = asRecord(res);
	if (rec && "Result" in rec) {
		const code = Number(rec.ResultCode);
		if (Number.isFinite(code) && code !== 0) {
			throw new Error(`${endpoint} 返回错误码 ${code}`);
		}
		return rec.Result as T;
	}
	return res as T;
}

export const tauriPlanetariumRpc: PlanetariumRpc = {
	chart3d: async (payload) => {
		const res = await invokeUniversalBackendRpc<unknown>("chart3d", payload);
		return unwrapUniversalEnvelope(res, "chart3d");
	},
	natalChart: async (payload) => {
		const raw = payload.params || {};
		const params = {
			date: raw.date,
			time: raw.time,
			zone: raw.zone,
			latitude: raw.latitude ?? raw.lat,
			longitude: raw.longitude ?? raw.lon,
			gender: raw.gender || "male",
			hsys: raw.hsys === undefined ? 1 : raw.hsys,
			zodiacal: raw.zodiacal === undefined ? 0 : raw.zodiacal,
		};
		const res = await calculateChartNative<{ result?: unknown } | null>({
			kind: "astrology",
			name: payload.name || "天文馆观测",
			params,
		});
		return res && res.result !== undefined ? res.result : res;
	},
	derivedChart: async (payload) => {
		const res = isTauri()
			? await invokeRustBackend<unknown>("astro_predictive_native", payload)
			: await invokeUniversalBackendRpc<unknown>("astro_predictive_native", payload);
		return unwrapUniversalEnvelope(res, "astro_predictive_native(harmonic)");
	},
};

function sourceError(status: PlanetariumSourceStatus, error: unknown): void {
	status.ok = false;
	status.error = error instanceof Error ? error.message : String(error);
}

/** 装配真实状态：各来源独立 fail-closed，绝不因单源失败造假。 */
export async function fetchPlanetariumState(
	request: ObservationRequest,
	options: FetchPlanetariumStateOptions = {},
): Promise<PlanetariumState> {
	const rpc = options.rpc || tauriPlanetariumRpc;
	const magLimit = Number.isFinite(Number(options.magLimit)) ? Number(options.magLimit) : 4;
	const requestParams = originalRequestParams(request);

	const sources = {
		bodies: { endpoint: "chart3d", ok: false } as PlanetariumSourceStatus,
		nodes: { endpoint: "chart3d(North Node/South Node = Swiss SE_TRUE_NODE)", ok: false } as PlanetariumSourceStatus,
		houses: { endpoint: "calculate_chart(kind=astrology)", ok: false } as PlanetariumSourceStatus,
		su28: { endpoint: "astro_predictive_native(method=harmonic).chart.chart.fixedStarSu28", ok: false } as PlanetariumSourceStatus,
		beidou: { endpoint: "chart3d(beidou = Swiss swe_fixstar_ut，LIST_BEIDOU 七星)", ok: false } as PlanetariumSourceStatus,
	};

	let jd = 0;
	let bodies: PlanetariumBody[] = [];
	let beidou: PlanetariumStarPoint[] = [];
	let chart3dResponse: UnknownRecord | null = null;
	try {
		chart3dResponse = asRecord(await rpc.chart3d({
			date: request.date,
			time: request.time,
			zone: request.zone,
			latitude: request.lat,
			longitude: request.lon,
			gender: "male",
			options: { center: "geo", includeMoon: true },
		}));
		jd = Number(chart3dResponse && chart3dResponse.jd) || 0;
		if (!jd) throw new Error("星历服务未返回儒略日");
		bodies = projectRealBodies(chart3dResponse, jd, request);
		if (!bodies.length) throw new Error("星历服务未返回天体数据");
		sources.bodies.ok = true;
		const nodes = planetariumNodes(bodies);
		if (nodes.status === "ready") sources.nodes.ok = true;
		else sourceError(sources.nodes, new Error(nodes.reason));
	} catch (error) {
		sourceError(sources.bodies, error);
		sourceError(sources.nodes, error);
	}

	try {
		if (!(jd > 0)) throw new Error("缺少真实儒略日（星历暂无数据），北斗无法投影");
		beidou = projectBeidou(chart3dResponse, jd, request);
		sources.beidou.ok = beidou.length === 7;
		if (!sources.beidou.ok) throw new Error("北斗投影失败");
	} catch (error) {
		sourceError(sources.beidou, error);
	}

	const overlays = jd > 0 ? buildOverlayGeometry(jd, request) : {
		horizon: { key: "horizon", label: "地平线", points: [] },
		meridian: { key: "meridian", label: "子午线", points: [] },
		equator: { key: "equator", label: "天赤道", points: [] },
		ecliptic: { key: "ecliptic", label: "黄道", points: [] },
		zodiac: [],
		houses: [],
	};

	const chartParams: UnknownRecord = {
		date: request.date,
		time: request.time,
		zone: request.zone,
		lat: request.lat,
		lon: request.lon,
		latitude: request.lat,
		longitude: request.lon,
		gender: "male",
		hsys: request.hsys === undefined ? 1 : request.hsys,
		zodiacal: 0,
		siderealAyanamsa: "",
		doubingSu28: 0,
		southchart: 0,
	};

	const readHouses = async () => {
		try {
			if (!(jd > 0)) throw new Error("缺少真实儒略日（星历暂无数据），宫头无法投影");
			const natal = asRecord(await rpc.natalChart({ kind: "astrology", name: "天文馆观测", params: chartParams }));
			const natalChart = asRecord(natal?.chart);
			const houses = natalChart && Array.isArray(natalChart.houses) ? natalChart.houses : null;
			if (!houses || houses.length !== 12) throw new Error("排盘结果暂未包含 12 宫宫头");
			overlays.houses = projectHouseCusps(houses, jd, request);
			sources.houses.ok = overlays.houses.length === 12;
			if (!sources.houses.ok) throw new Error("宫头投影失败");
		} catch (error) {
			sourceError(sources.houses, error);
		}
	};

	const readSu28 = async (): Promise<PlanetariumStarPoint[]> => {
		try {
			if (!(jd > 0)) throw new Error("缺少真实儒略日（星历暂无数据），距星无法投影");
			const derived = asRecord(await rpc.derivedChart({ method: "harmonic", params: { ...chartParams, harmonic: 1 } }));
			const derivedInner = asRecord(asRecord(derived?.chart)?.chart);
			const stars = derivedInner?.fixedStarSu28;
			if (!Array.isArray(stars) || stars.length !== 28) throw new Error("排盘结果暂未包含 28 宿距星");
			const su28 = projectSu28(stars, jd, request);
			sources.su28.ok = su28.length === 28;
			if (!sources.su28.ok) throw new Error("距星投影失败");
			return su28;
		} catch (error) {
			sourceError(sources.su28, error);
			return [];
		}
	};
	const [, su28] = await Promise.all([readHouses(), readSu28()]);

	const sun = bodies.find((body) => body.id === "Sun");
	const sunAltitude = sun ? Number(sun.altitudeAppa) : null;
	const skyMode = sunAltitude === null ? "unknown"
		: sunAltitude > 0 ? "day"
			: sunAltitude > -6 ? "civilTwilight"
				: sunAltitude > -12 ? "nauticalTwilight"
					: sunAltitude > -18 ? "astronomicalTwilight" : "night";

	return {
		version: "planetarium-mobile-v1",
		observer: {
			date: request.date,
			time: request.time,
			zone: request.zone,
			lat: Number(request.lat) || 0,
			lon: Number(request.lon) || 0,
			jd,
		},
		bodies,
		overlays,
		traditions: { su28, beidou },
		sky: { sunAltitude, mode: skyMode },
		sources,
		meta: {
			ephemerisSources: sources.bodies.ok ? ["rust:chart3d(swiss-ephemeris)"] : [],
			requestParams,
			magLimit,
			starLimit: starLimitForMag(magLimit),
		},
	};
}
