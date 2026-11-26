/**
 * 天文馆真实状态装配（七图层 + 真实行星星历）。
 *
 * 口径（铁律）：
 *  - 行星/月位置一律来自 Rust 真实星历端点 chart3d（瑞士星历 bodies），绝不本地近似；
 *  - 宫位来自 Rust 命盘端点（真实宫头）；二十八宿来自 Rust 派生盘端点（真实距星 fixstar_ut）；
 *  - 北斗七星原版来自 PerChart.getBeiDou，Rust 侧无生产者 → 显式未取数（fail-closed）；
 *  - 地平/子午/赤道/黄道/星座区间为**恒定球面几何定义**（与原版后端 _build_overlays 同常量），
 *    投影一律走 vendored planetariumProjection.js（与后端同口径的视高度含大气折射）；
 *  - 任一来源失败即在该来源上标记 error，界面显式「未取数」，不以估算值顶替。
 *
 * 原版契约（services/planetarium.js + webplanetariumsrv.py:783 state()）：
 *  POST /planetarium/state → observer/bodies/stars/overlays/traditions/sky/meta（+门控 events/trails）。
 *  参数用 vendored buildRequestParams 逐字生成（见 originalRequestParams）。
 */
import {
	eclipticToEquatorial,
	equatorialToHorizontal,
	normalizeDegrees,
	projectedEquatorialItem,
} from "./planetariumProjection.js";
import { buildRequestParams, starLimitForMag } from "./planetariumLayers.js";
import { calculateChartNative, invokeRustBackend, invokeUniversalBackendRpc, isTauri } from "../tauriBridge";

export interface ObservationRequest {
	date: string;
	time: string;
	zone: string;
	lat: number;
	lon: number;
	name?: string;
	pos?: string;
	hsys?: number;
}

export interface PlanetariumSourceStatus {
	endpoint: string;
	ok: boolean;
	error?: string;
}

export interface PlanetariumBody {
	id: string;
	name: string;
	/** 真实黄经/黄纬（度） */
	lon: number;
	lat: number;
	/**
	 * 星历给出的地心距（AU）。交点不是实体，Swiss 对其返回的是该处月球轨道半径
	 * （见 `distNote`）；`distDefined:false` 时此值不可当真值显示。
	 */
	dist: number;
	/**
	 * chart3d 交点口径（仅南北交点携带，其它天体 undefined）：
	 * `true` = 真交点（Swiss SE_TRUE_NODE）、`mean` = 平交点（Swiss SE_MEAN_NODE）。
	 * 星历没标注就保持 undefined —— 绝不在此补默认值（否则等于伪造口径）。
	 */
	nodeType?: "true" | "mean";
	/** chart3d 逐体星历入口（交点为 "swiss-ephemeris SE_TRUE_NODE" / "SE_MEAN_NODE"） */
	nodeSource?: string;
	/** 星历是否给出该量：false = 距离无定义，不得按 0 展示成真实距离 */
	distDefined?: boolean;
	/** 距离语义说明（交点：「交点＝月球轨道上的点，Swiss 返回该处月轨半径」） */
	distNote?: string;
	ra: number;
	decl: number;
	altitudeTrue: number;
	altitudeAppa: number;
	azimuth: number;
	visible: boolean;
	horizonState: string;
	ephemerisSource: string;
}

export interface PlanetariumOverlayPoint {
	[key: string]: any;
}

export interface PlanetariumState {
	version: string;
	observer: {
		date: string;
		time: string;
		zone: string;
		lat: number;
		lon: number;
		jd: number;
	};
	bodies: PlanetariumBody[];
	overlays: {
		horizon: { key: string; label: string; points: PlanetariumOverlayPoint[] };
		meridian: { key: string; label: string; points: PlanetariumOverlayPoint[] };
		equator: { key: string; label: string; points: PlanetariumOverlayPoint[] };
		ecliptic: { key: string; label: string; points: PlanetariumOverlayPoint[] };
		zodiac: any[];
		houses: any[];
	};
	traditions: {
		su28: any[];
		beidou: any[];
	};
	sky: { sunAltitude: number | null; mode: string };
	sources: {
		bodies: PlanetariumSourceStatus;
		/** 南北交点（chart3d bodies 内的 North Node / South Node，Swiss 真交点） */
		nodes: PlanetariumSourceStatus;
		houses: PlanetariumSourceStatus;
		su28: PlanetariumSourceStatus;
		beidou: PlanetariumSourceStatus;
	};
	meta: {
		ephemerisSources: string[];
		requestParams: Record<string, any>;
		magLimit: number;
		starLimit: number;
	};
}

export interface PlanetariumRpc {
	/** Rust 真实星历（瑞士星历 bodies；universal_backend_rpc "chart3d"） */
	chart3d(payload: Record<string, any>): Promise<any>;
	/** Rust 命盘（calculate_chart kind=astrology；真实宫头 cusps） */
	natalChart(payload: { kind: string; name: string; params: Record<string, any> }): Promise<any>;
	/** Rust 派生盘（astro_predictive_native；法线 chart.fixedStarSu28 真实距星） */
	derivedChart(payload: { method: string; params: Record<string, any> }): Promise<any>;
}

/**
 * universal_backend_rpc 信封解包：{ ResultCode, Result } → Result（与 /jdn/*、/india/* 等端点同口径）。
 * 非 0 错误码显式抛错（fail-closed），绝不把错误信封当数据用。
 */
export function unwrapUniversalEnvelope<T = any>(res: any, endpoint: string): T {
	if (res && typeof res === "object" && "Result" in res) {
		const code = Number((res as any).ResultCode);
		if (Number.isFinite(code) && code !== 0) {
			throw new Error(`${endpoint} 返回错误码 ${code}`);
		}
		return (res as any).Result as T;
	}
	return res as T;
}

export const tauriPlanetariumRpc: PlanetariumRpc = {
	// chart3d 统一走 universal_backend_rpc("chart3d") 双通道：
	//  - 桌面 universal_backend_rpc → chart3d_state::compute（Swiss 真实星历）；
	//  - 浏览器 /api/v1/predict/native → 同一 chart3d_state（含南北交点与北斗七星）。
	// 不再走 /api/v1/calculate 的 legacy 契约（该契约不含交点/北斗）。
	chart3d: async (payload) => {
		const res: any = await invokeUniversalBackendRpc("chart3d", payload);
		return unwrapUniversalEnvelope(res, "chart3d");
	},
	// 命盘宫头：calculate_chart(kind=astrology)。/api/v1/calculate 契约只接受
	// date/time/zone/latitude/longitude/gender/hsys/zodiacal（options 另拆），
	// 故这里把天文馆请求规整为该契约形状；真实宫头仍由 Swiss 引擎求出。
	natalChart: async (payload) => {
		const raw: any = payload.params || {};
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
		const res: any = await calculateChartNative({ kind: "astrology", name: payload.name || "天文馆观测", params });
		return res && res.result !== undefined ? res.result : res;
	},
	// 二十八宿距星：astro_predictive_native(method=harmonic)。
	// 桌面沿用原生 command（行为不变）；浏览器走 /api/v1/predict/native 白名单端点。
	// 两路信封不同（桌面直返 / 网页 {ResultCode,Result}），统一解包后交调用方。
	derivedChart: async (payload) => {
		const res: any = isTauri()
			? await invokeRustBackend("astro_predictive_native", payload)
			: await invokeUniversalBackendRpc("astro_predictive_native", payload);
		return unwrapUniversalEnvelope(res, "astro_predictive_native(harmonic)");
	},
};

const ZODIAC_LABELS = ["白羊", "金牛", "双子", "巨蟹", "狮子", "处女", "天秤", "天蝎", "射手", "摩羯", "水瓶", "双鱼"];
const BODY_CN: Record<string, string> = {
	Sun: "太阳", Moon: "月亮", Mercury: "水星", Venus: "金星", Mars: "火星",
	Jupiter: "木星", Saturn: "土星", Uranus: "天王星", Neptune: "海王星", Pluto: "冥王星",
	"North Node": "北交点", "South Node": "南交点",
};

function pad(value: number, width = 2): string {
	return String(value).padStart(width, "0");
}

/** 与原版客户端同式的请求参数（沿用 vendored buildRequestParams，逐字口径）。 */
export function originalRequestParams(request: ObservationRequest): Record<string, any> {
	const dateParts = String(request.date).replace(/\//g, "-").split("-").map(Number);
	const timeParts = String(request.time || "12:00:00").split(":").map(Number);
	const fields = {
		lat: { value: request.lat },
		lon: { value: request.lon },
		gpsLat: { value: request.lat },
		gpsLon: { value: request.lon },
		name: { value: request.name === undefined ? null : request.name },
		pos: { value: request.pos === undefined ? null : request.pos },
		hsys: { value: request.hsys === undefined ? 1 : request.hsys },
	};
	const time = {
		ad: 1,
		zone: request.zone,
		format: (pattern: string) => (pattern === "YYYY/MM/DD"
			? `${dateParts[0]}/${pad(dateParts[1])}/${pad(dateParts[2])}`
			: `${pad(timeParts[0] || 0)}:${pad(timeParts[1] || 0)}:${pad(timeParts[2] || 0)}`),
	};
	return buildRequestParams(fields, time);
}

function observerOf(request: ObservationRequest) {
	return { lat: Number(request.lat) || 0, lon: Number(request.lon) || 0 };
}

function annotate(item: Record<string, any>, jd: number, request: ObservationRequest): any {
	const projected = jd ? projectedEquatorialItem(item, jd, observerOf(request)) : item;
	return Object.assign({}, item, projected);
}

/**
 * 恒定几何叠加层（与原版后端 webplanetariumsrv.py:548-611 _build_overlays 同常量同口径）。
 * 地平/子午为常量；赤道/黄道/星座区间为真实大圆/分带 + vendored 投影。
 */
export function buildOverlayGeometry(jd: number, request: ObservationRequest): PlanetariumState["overlays"] {
	const observer = observerOf(request);
	const horizonPoints: any[] = [];
	for (let az = 0; az <= 360; az += 5) {
		horizonPoints.push({ azimuth: az, altitudeTrue: 0, altitudeAppa: 0 });
	}
	const meridianPoints: any[] = [];
	for (let alt = -80; alt <= 90; alt += 5) {
		meridianPoints.push({ azimuth: 180, altitudeTrue: alt, altitudeAppa: alt });
	}
	const equatorPoints: any[] = [];
	for (let ra = 0; ra <= 360; ra += 5) {
		const horizontal = equatorialToHorizontal(ra, 0, jd, observer) || {};
		equatorPoints.push(Object.assign({ ra, decl: 0 }, horizontal));
	}
	const eclipticPoint = (lon: number) => {
		const eq = eclipticToEquatorial(lon, 0, jd) || { ra: lon, decl: 0 };
		const horizontal = equatorialToHorizontal(eq.ra, eq.decl, jd, observer) || {};
		return Object.assign({ lon, lat: 0, ra: eq.ra, decl: eq.decl }, horizontal);
	};
	const eclipticPoints: any[] = [];
	for (let lon = 0; lon <= 360; lon += 2) {
		eclipticPoints.push(eclipticPoint(lon));
	}
	const zodiac = ZODIAC_LABELS.map((label, index) => {
		const startLon = index * 30;
		const points: any[] = [];
		for (let lon = startLon; lon <= startLon + 30; lon += 2) {
			points.push(eclipticPoint(lon));
		}
		return { key: `zodiac-${index}`, label, startLon, endLon: startLon + 30, points };
	});
	return {
		horizon: { key: "horizon", label: "地平线", points: horizonPoints },
		meridian: { key: "meridian", label: "子午线", points: meridianPoints },
		equator: { key: "equator", label: "天赤道", points: equatorPoints },
		ecliptic: { key: "ecliptic", label: "黄道", points: eclipticPoints },
		zodiac,
		houses: [],
	};
}

/** Rust chart3d → 真实星历天体（黄经/黄纬/地心距 → 赤道/地平，投影走 vendored 模块）。 */
export function projectRealBodies(chart3d: any, jd: number, request: ObservationRequest): PlanetariumBody[] {
	const list = (chart3d && Array.isArray(chart3d.bodies)) ? chart3d.bodies : [];
	return list.map((body: any) => {
		const lon = Number(body.lon);
		const lat = Number(body.lat);
		const eq = eclipticToEquatorial(lon, lat, jd) || { ra: lon, decl: 0 };
		const horizontal = equatorialToHorizontal(eq.ra, eq.decl, jd, observerOf(request)) || {
			altitudeTrue: 0, altitudeAppa: 0, azimuth: 0,
		};
		const visible = Number(horizontal.altitudeAppa) > 0;
		const projected: PlanetariumBody = {
			id: String(body.id),
			name: BODY_CN[body.id] || String(body.id),
			lon,
			lat,
			dist: Number(body.dist),
			ra: eq.ra,
			decl: eq.decl,
			altitudeTrue: horizontal.altitudeTrue,
			altitudeAppa: horizontal.altitudeAppa,
			azimuth: horizontal.azimuth,
			visible,
			horizonState: visible ? "可见" : "地平线下",
			ephemerisSource: String((chart3d && chart3d.source) || "swiss-ephemeris"),
		};
		// 交点口径/距离定义域：只转发星历**真实给到**的字段，缺就不补（补默认值等于伪造口径）。
		if (body.nodeType === "true" || body.nodeType === "mean") projected.nodeType = body.nodeType;
		if (typeof body.nodeSource === "string" && body.nodeSource) projected.nodeSource = body.nodeSource;
		if (typeof body.distDefined === "boolean") projected.distDefined = body.distDefined;
		if (typeof body.distNote === "string" && body.distNote) projected.distNote = body.distNote;
		return projected;
	});
}

/** 交点口径中文标签（严格按星历标注，未标注不许写成「真交点」）。 */
export function nodeTypeLabel(nodeType?: "true" | "mean" | string): string {
	if (nodeType === "true") return "真交点（Swiss SE_TRUE_NODE）";
	if (nodeType === "mean") return "平交点（Swiss SE_MEAN_NODE，平均运动口径）";
	return "口径未标注";
}

export interface PlanetariumNodes {
	north?: PlanetariumBody;
	south?: PlanetariumBody;
	/** 两交点黄经互差（度）；只有两体都是真实值时给，缺一即 null */
	gap: number | null;
	/**
	 * `ready` = 南北交点均为真实星历值且口径已标注；
	 * `unlabeled` = 有真实值但星历未标注口径（不猜 true/mean）；
	 * `missing` = 至少缺一体 → 前端显式未取数，绝不补造。
	 */
	status: "ready" | "unlabeled" | "missing";
	reason: string;
}

/**
 * 从真实 bodies 里取南北交点（chart3d 的 North Node / South Node）。
 * 缺数据一律 fail-closed：不返回任何合成点，也不把平交点冒充真交点。
 */
export function planetariumNodes(bodies: PlanetariumBody[]): PlanetariumNodes {
	const find = (id: string) => (Array.isArray(bodies) ? bodies : [])
		.find((body) => body && body.id === id && Number.isFinite(Number(body.lon)));
	const north = find("North Node");
	const south = find("South Node");
	if (!north || !south) {
		const missing = [!north ? "北交点" : "", !south ? "南交点" : ""].filter(Boolean).join("、");
		return {
			north, south, gap: null, status: "missing",
			reason: `chart3d 未返回${missing}（完整 bodies 含 North Node/South Node；不以上升点/平均运动点代替）`,
		};
	}
	const gap = normalizeDegrees(Number(south.lon) - Number(north.lon));
	const labeled = !!north.nodeType && !!south.nodeType;
	if (!labeled) {
		return {
			north, south, gap, status: "unlabeled",
			reason: "星历未标注交点口径（nodeType），不判定真/平交点",
		};
	}
	if (north.nodeType !== south.nodeType) {
		return {
			north, south, gap, status: "unlabeled",
			reason: `南北交点口径不一致（${north.nodeType}/${south.nodeType}）`,
		};
	}
	return { north, south, gap, status: "ready", reason: "" };
}

/** 宫头：Rust 命盘 chart.houses（真实宫头 lon）→ 追加地平坐标（与原版 _altaz_from_ecliptic 同式）。 */
export function projectHouseCusps(houses: any[], jd: number, request: ObservationRequest): any[] {
	return (Array.isArray(houses) ? houses : []).map((house: any) => {
		const lon = Number(house.lon);
		const eq = eclipticToEquatorial(lon, 0, jd) || { ra: lon, decl: 0 };
		const horizontal = equatorialToHorizontal(eq.ra, eq.decl, jd, observerOf(request)) || {};
		return Object.assign({}, house, { lon, ra: eq.ra, decl: eq.decl }, horizontal);
	});
}

/** 二十八宿距星：Rust fixedStarSu28（真实 ra/decl）→ 追加地平坐标（原版 createSu28Sectors 消费）。 */
export function projectSu28(stars: any[], jd: number, request: ObservationRequest): any[] {
	return (Array.isArray(stars) ? stars : []).map((star) => annotate(star, jd, request));
}

/**
 * 北斗七星：chart3d 回包 `beidou` 段（Swiss `swe_fixstar_ut` 真实恒星位置，原版
 * `flatlib const.LIST_BEIDOU` 同序七星）→ 追加地平坐标（原版 createTraditionalLayer
 * 消费 altitudeAppa/azimuth）。
 *
 * fail-closed：缺段、`included:false`、星数 ≠ 7、任一星 lon/lat/ra/decl 非有限值，
 * 一律抛错由调用方标「未取数」；绝不返回部分星、也不以星表 J2000 常量顶替。
 */
export function projectBeidou(chart3d: any, jd: number, request: ObservationRequest): any[] {
	const meta = chart3d && chart3d.beidou;
	if (!meta || meta.included !== true) {
		throw new Error(`chart3d 未返回北斗七星（${(meta && meta.reason) || "无 beidou 段"}）`);
	}
	const stars = Array.isArray(meta.stars) ? meta.stars : [];
	if (stars.length !== 7) throw new Error(`chart3d 北斗星数不是 7（实得 ${stars.length}）`);
	for (const star of stars) {
		for (const key of ["lon", "lat", "ra", "decl"]) {
			if (!Number.isFinite(Number(star && star[key]))) {
				throw new Error(`北斗 ${(star && star.id) || "?"} 的 ${key} 不是有限真实值`);
			}
		}
	}
	if (!(jd > 0)) throw new Error("缺少真实儒略日（chart3d 未取数），北斗无法投影");
	return stars.map((star: any) => annotate(star, jd, request));
}

/** 北斗取数状态（供面板/快照显示真实星数与来源，缺数据时给出原因）。 */
export interface PlanetariumBeidou {
	stars: any[];
	status: "ready" | "missing";
	reason: string;
}

export function planetariumBeidou(beidou: any[], sourceOk: boolean, sourceErrorText?: string): PlanetariumBeidou {
	const stars = Array.isArray(beidou) ? beidou : [];
	if (sourceOk && stars.length === 7) return { stars, status: "ready", reason: "" };
	return {
		stars,
		status: "missing",
		reason: sourceErrorText || `北斗七星不足七颗（实得 ${stars.length}）`,
	};
}

function sourceError(status: PlanetariumSourceStatus, error: unknown): void {
	status.ok = false;
	status.error = error instanceof Error ? error.message : String(error);
}

export interface FetchPlanetariumStateOptions {
	magLimit?: number;
	rpc?: PlanetariumRpc;
}

/**
 * 装配真实状态：各来源独立 fail-closed，绝不因单源失败造假。
 * 全部来源失败时仍返回结构完整的状态（七层全部显式未取数）。
 */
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
	let beidou: any[] = [];
	let chart3dResponse: any = null;
	try {
		// 不传 includeNodes/includeBeidou：Rust chart3d 侧两者默认 true（原版 bodies 含南北交点、
		// 原版图层面板默认开北斗）。
		chart3dResponse = await rpc.chart3d({
			date: request.date,
			time: request.time,
			zone: request.zone,
			// chart3d 本身按儒略日算地心坐标，经纬度不参与计算；但浏览器 /api/v1/calculate
			// 的契约校验要求完整出生参数（latitude/longitude/gender），故按真实观测地透传。
			latitude: request.lat,
			longitude: request.lon,
			gender: "male",
			options: { center: "geo", includeMoon: true },
		});
		jd = Number(chart3dResponse && chart3dResponse.jd) || 0;
		if (!jd) throw new Error("chart3d 未返回真实儒略日");
		bodies = projectRealBodies(chart3dResponse, jd, request);
		if (!bodies.length) throw new Error("chart3d 未返回任何真实天体");
		sources.bodies.ok = true;
		// 交点来源独立 fail-closed：两体齐、值为真实星历、口径已标注才算取数。
		const nodes = planetariumNodes(bodies);
		if (nodes.status === "ready") sources.nodes.ok = true;
		else sourceError(sources.nodes, new Error(nodes.reason));
	} catch (error) {
		sourceError(sources.bodies, error);
		sourceError(sources.nodes, error);
	}

	// 北斗独立 fail-closed：缺 beidou 段只影响北斗一源，绝不拖累 bodies/交点（反之亦然）。
	try {
		if (!(jd > 0)) throw new Error("缺少真实儒略日（chart3d 未取数），北斗无法投影");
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

	const chartParams = {
		date: request.date,
		time: request.time,
		zone: request.zone,
		lat: request.lat,
		lon: request.lon,
		latitude: request.lat,
		longitude: request.lon,
		// harmonic 端点当前不消费性别，但保持与命盘请求同形的完整出生参，避免两路参数漂移。
		gender: "male",
		hsys: request.hsys === undefined ? 1 : request.hsys,
		zodiacal: 0,
		siderealAyanamsa: "",
		doubingSu28: 0,
		southchart: 0,
	};

	// 宫头和距星都依赖 chart3d 的真实儒略日，二者可以并行取数。
	const readHouses = async () => {
		try {
			if (!(jd > 0)) throw new Error("缺少真实儒略日（chart3d 未取数），宫头无法投影");
			const natal = await rpc.natalChart({ kind: "astrology", name: "天文馆观测", params: chartParams });
			const houses = natal && natal.chart && Array.isArray(natal.chart.houses) ? natal.chart.houses : null;
			if (!houses || houses.length !== 12) throw new Error("命盘端点未返回 12 宫真实宫头");
			overlays.houses = projectHouseCusps(houses, jd, request);
			sources.houses.ok = overlays.houses.length === 12;
			if (!sources.houses.ok) throw new Error("宫头投影失败");
		} catch (error) {
			sourceError(sources.houses, error);
		}
	};

	const readSu28 = async () => {
		try {
			if (!(jd > 0)) throw new Error("缺少真实儒略日（chart3d 未取数），距星无法投影");
			const derived = await rpc.derivedChart({ method: "harmonic", params: { ...chartParams, harmonic: 1 } });
			const stars = derived?.chart?.chart?.fixedStarSu28;
			if (!Array.isArray(stars) || stars.length !== 28) throw new Error("派生盘端点未返回 28 真实距星");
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

	// 北斗：真实值来自同一次 chart3d 回包的 beidou 段（Swiss fixstar_ut）；
	// 缺段/星数不足/坐标非法一律显式未取数，绝不用星表近似或 J2000 常量顶替。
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
