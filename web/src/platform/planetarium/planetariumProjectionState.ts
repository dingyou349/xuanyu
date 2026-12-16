/**
 * 天文馆球面几何叠加层、天体与传统星宿投影模块（拆自 planetariumState.ts，零 explicit any）。
 */
import {
	eclipticToEquatorial,
	equatorialToHorizontal,
	normalizeDegrees,
	projectedEquatorialItem,
} from "./planetariumProjection.js";
import { buildRequestParams } from "./planetariumLayers.js";

export type UnknownRecord = Record<string, unknown>;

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
	lon: number;
	lat: number;
	dist: number;
	nodeType?: "true" | "mean";
	nodeSource?: string;
	distDefined?: boolean;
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
	azimuth?: number;
	altitudeTrue?: number;
	altitudeAppa?: number;
	ra?: number;
	decl?: number;
	lon?: number;
	lat?: number;
	[key: string]: unknown;
}

export interface PlanetariumZodiacOverlay {
	key: string;
	label: string;
	startLon: number;
	endLon: number;
	points: PlanetariumOverlayPoint[];
}

export interface PlanetariumHouseOverlay extends PlanetariumOverlayPoint {
	id?: string;
	lon: number;
	ra: number;
	decl: number;
}

export interface PlanetariumStarPoint extends PlanetariumOverlayPoint {
	id?: string;
	name?: string;
	cn?: string;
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
		zodiac: PlanetariumZodiacOverlay[];
		houses: PlanetariumHouseOverlay[];
	};
	traditions: {
		su28: PlanetariumStarPoint[];
		beidou: PlanetariumStarPoint[];
	};
	sky: { sunAltitude: number | null; mode: string };
	sources: {
		bodies: PlanetariumSourceStatus;
		nodes: PlanetariumSourceStatus;
		houses: PlanetariumSourceStatus;
		su28: PlanetariumSourceStatus;
		beidou: PlanetariumSourceStatus;
	};
	meta: {
		ephemerisSources: string[];
		requestParams: UnknownRecord;
		magLimit: number;
		starLimit: number;
	};
}

export interface PlanetariumRpc {
	chart3d(payload: UnknownRecord): Promise<unknown>;
	natalChart(payload: { kind: string; name: string; params: UnknownRecord }): Promise<unknown>;
	derivedChart(payload: { method: string; params: UnknownRecord }): Promise<unknown>;
}

export interface PlanetariumNodes {
	north?: PlanetariumBody;
	south?: PlanetariumBody;
	gap: number | null;
	status: "ready" | "unlabeled" | "missing";
	reason: string;
}

export interface PlanetariumBeidou {
	stars: PlanetariumStarPoint[];
	status: "ready" | "missing";
	reason: string;
}

export interface FetchPlanetariumStateOptions {
	magLimit?: number;
	rpc?: PlanetariumRpc;
}

const ZODIAC_LABELS = ["白羊", "金牛", "双子", "巨蟹", "狮子", "处女", "天秤", "天蝎", "射手", "摩羯", "水瓶", "双鱼"];
const BODY_CN: Record<string, string> = {
	Sun: "太阳", Moon: "月亮", Mercury: "水星", Venus: "金星", Mars: "火星",
	Jupiter: "木星", Saturn: "土星", Uranus: "天王星", Neptune: "海王星", Pluto: "冥王星",
	"North Node": "北交点", "South Node": "南交点",
};

function pad(value: number, width = 2): string {
	return String(value).padStart(width, "0");
}

function asRecord(value: unknown): UnknownRecord | null {
	return value && typeof value === "object" && !Array.isArray(value) ? (value as UnknownRecord) : null;
}

/** 与原版客户端同式的请求参数（沿用 vendored buildRequestParams，逐字口径）。 */
export function originalRequestParams(request: ObservationRequest): UnknownRecord {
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
			? `${dateParts[0]}/${pad(dateParts[1]!)}/${pad(dateParts[2]!)}`
			: `${pad(timeParts[0] || 0)}:${pad(timeParts[1] || 0)}:${pad(timeParts[2] || 0)}`),
	};
	return buildRequestParams(fields, time) as UnknownRecord;
}

function observerOf(request: ObservationRequest) {
	return { lat: Number(request.lat) || 0, lon: Number(request.lon) || 0 };
}

function annotate(item: UnknownRecord, jd: number, request: ObservationRequest): PlanetariumStarPoint {
	const projected = jd ? projectedEquatorialItem(item, jd, observerOf(request)) : item;
	return Object.assign({}, item, projected) as PlanetariumStarPoint;
}

/** 恒定几何叠加层（与原版后端 _build_overlays 同常量同口径）。 */
export function buildOverlayGeometry(jd: number, request: ObservationRequest): PlanetariumState["overlays"] {
	const observer = observerOf(request);
	const horizonPoints: PlanetariumOverlayPoint[] = [];
	for (let az = 0; az <= 360; az += 5) {
		horizonPoints.push({ azimuth: az, altitudeTrue: 0, altitudeAppa: 0 });
	}
	const meridianPoints: PlanetariumOverlayPoint[] = [];
	for (let alt = -80; alt <= 90; alt += 5) {
		meridianPoints.push({ azimuth: 180, altitudeTrue: alt, altitudeAppa: alt });
	}
	const equatorPoints: PlanetariumOverlayPoint[] = [];
	for (let ra = 0; ra <= 360; ra += 5) {
		const horizontal = (equatorialToHorizontal(ra, 0, jd, observer) || {}) as UnknownRecord;
		equatorPoints.push(Object.assign({ ra, decl: 0 }, horizontal));
	}
	const eclipticPoint = (lon: number): PlanetariumOverlayPoint => {
		const eq = (eclipticToEquatorial(lon, 0, jd) || { ra: lon, decl: 0 }) as { ra: number; decl: number };
		const horizontal = (equatorialToHorizontal(eq.ra, eq.decl, jd, observer) || {}) as UnknownRecord;
		return Object.assign({ lon, lat: 0, ra: eq.ra, decl: eq.decl }, horizontal);
	};
	const eclipticPoints: PlanetariumOverlayPoint[] = [];
	for (let lon = 0; lon <= 360; lon += 2) {
		eclipticPoints.push(eclipticPoint(lon));
	}
	const zodiac: PlanetariumZodiacOverlay[] = ZODIAC_LABELS.map((label, index) => {
		const startLon = index * 30;
		const points: PlanetariumOverlayPoint[] = [];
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

/** Rust chart3d → 真实星历天体。 */
export function projectRealBodies(chart3d: unknown, jd: number, request: ObservationRequest): PlanetariumBody[] {
	const rec = asRecord(chart3d);
	const list = rec && Array.isArray(rec.bodies) ? rec.bodies : [];
	return list.map((rawBody) => {
		const body = asRecord(rawBody) || {};
		const lon = Number(body.lon);
		const lat = Number(body.lat);
		const eq = (eclipticToEquatorial(lon, lat, jd) || { ra: lon, decl: 0 }) as { ra: number; decl: number };
		const horizontal = (equatorialToHorizontal(eq.ra, eq.decl, jd, observerOf(request)) || {
			altitudeTrue: 0, altitudeAppa: 0, azimuth: 0,
		}) as { altitudeTrue: number; altitudeAppa: number; azimuth: number };
		const visible = Number(horizontal.altitudeAppa) > 0;
		const id = String(body.id);
		const projected: PlanetariumBody = {
			id,
			name: BODY_CN[id] || id,
			lon, lat,
			dist: Number(body.dist),
			ra: eq.ra, decl: eq.decl,
			altitudeTrue: horizontal.altitudeTrue,
			altitudeAppa: horizontal.altitudeAppa,
			azimuth: horizontal.azimuth,
			visible,
			horizonState: visible ? "可见" : "地平线下",
			ephemerisSource: String((rec && rec.source) || "swiss-ephemeris"),
		};
		if (body.nodeType === "true" || body.nodeType === "mean") projected.nodeType = body.nodeType;
		if (typeof body.nodeSource === "string" && body.nodeSource) projected.nodeSource = body.nodeSource;
		if (typeof body.distDefined === "boolean") projected.distDefined = body.distDefined;
		if (typeof body.distNote === "string" && body.distNote) projected.distNote = body.distNote;
		return projected;
	});
}

/** 交点口径中文标签（严格按星历标注，未标注不许写成「真交点」）。 */
export function nodeTypeLabel(nodeType?: "true" | "mean" | string): string {
	if (nodeType === "true") return "真交点";
	if (nodeType === "mean") return "平交点（平均运动口径）";
	return "口径未标注";
}

/** 从真实 bodies 里取南北交点（缺数据 fail-closed）。 */
export function planetariumNodes(bodies: PlanetariumBody[]): PlanetariumNodes {
	const find = (id: string) => (Array.isArray(bodies) ? bodies : [])
		.find((body) => body && body.id === id && Number.isFinite(Number(body.lon)));
	const north = find("North Node");
	const south = find("South Node");
	if (!north || !south) {
		const missing = [!north ? "北交点" : "", !south ? "南交点" : ""].filter(Boolean).join("、");
		return { north, south, gap: null, status: "missing", reason: `星历暂未返回${missing}数据` };
	}
	const gap = normalizeDegrees(Number(south.lon) - Number(north.lon));
	const labeled = Boolean(north.nodeType && south.nodeType);
	if (!labeled) {
		return { north, south, gap, status: "unlabeled", reason: "星历未标注交点口径，暂不区分真/平交点" };
	}
	if (north.nodeType !== south.nodeType) {
		return { north, south, gap, status: "unlabeled", reason: `南北交点口径不一致（${north.nodeType}/${south.nodeType}）` };
	}
	return { north, south, gap, status: "ready", reason: "" };
}

/** 宫头：Rust 命盘 chart.houses → 追加地平坐标。 */
export function projectHouseCusps(houses: unknown[], jd: number, request: ObservationRequest): PlanetariumHouseOverlay[] {
	return (Array.isArray(houses) ? houses : []).map((rawHouse) => {
		const house = asRecord(rawHouse) || {};
		const lon = Number(house.lon);
		const eq = (eclipticToEquatorial(lon, 0, jd) || { ra: lon, decl: 0 }) as { ra: number; decl: number };
		const horizontal = (equatorialToHorizontal(eq.ra, eq.decl, jd, observerOf(request)) || {}) as UnknownRecord;
		return Object.assign({}, house, { lon, ra: eq.ra, decl: eq.decl }, horizontal) as PlanetariumHouseOverlay;
	});
}

/** 二十八宿距星：Rust fixedStarSu28 → 追加地平坐标。 */
export function projectSu28(stars: unknown[], jd: number, request: ObservationRequest): PlanetariumStarPoint[] {
	return (Array.isArray(stars) ? stars : []).map((star) => annotate(asRecord(star) || {}, jd, request));
}

/** 北斗七星：chart3d 回包 beidou 段 → 追加地平坐标（fail-closed）。 */
export function projectBeidou(chart3d: unknown, jd: number, request: ObservationRequest): PlanetariumStarPoint[] {
	const rec = asRecord(chart3d);
	const meta = asRecord(rec?.beidou);
	if (!meta || meta.included !== true) {
		throw new Error(`暂未返回北斗七星（${(meta && typeof meta.reason === "string" && meta.reason) || "暂无北斗数据"}）`);
	}
	const stars = Array.isArray(meta.stars) ? meta.stars : [];
	if (stars.length !== 7) throw new Error(`北斗星数不是 7（实得 ${stars.length}）`);
	for (const rawStar of stars) {
		const star = asRecord(rawStar);
		for (const key of ["lon", "lat", "ra", "decl"] as const) {
			if (!Number.isFinite(Number(star && star[key]))) {
				throw new Error(`北斗 ${(star && String(star.id)) || "?"} 的 ${key} 不是有限真实值`);
			}
		}
	}
	if (!(jd > 0)) throw new Error("缺少真实儒略日（星历暂无数据），北斗无法投影");
	return stars.map((star) => annotate(asRecord(star) || {}, jd, request));
}

export function planetariumBeidou(
	beidou: PlanetariumStarPoint[],
	sourceOk: boolean,
	sourceErrorText?: string,
): PlanetariumBeidou {
	const stars = Array.isArray(beidou) ? beidou : [];
	if (sourceOk && stars.length === 7) return { stars, status: "ready", reason: "" };
	return {
		stars,
		status: "missing",
		reason: sourceErrorText || `北斗七星不足七颗（实得 ${stars.length}）`,
	};
}
