import type React from "react";
import {
	clamp,
	degToRad,
	normalizeDegrees,
	type PlanetariumRpc,
} from "../../platform/planetarium";
import type { PlanetariumChartParams, PlanetariumFields } from "../../planetarium/planetariumTypes";

export interface PlanetariumLayersPanelProps {
	active?: boolean;
	chartParams?: PlanetariumChartParams;
	fields?: PlanetariumFields;
	theme?: string;
	height?: number;
	/** 星等上限（默认 4，约 520 颗亮星） */
	magLimit?: number;
	/** 端点注入（测试/前端直连）；默认走原生星历通道 */
	rpc?: PlanetariumRpc;
}

export interface ScreenPoint {
	x: number;
	y: number;
}

export interface Vector3Point {
	x: number;
	y: number;
	z: number;
}

export interface LayerRecordColorObject {
	r: number;
	g: number;
	b: number;
}

export interface LayerRecordLine {
	name?: string;
	enabled?: boolean;
	alpha?: number;
	color?: number[] | LayerRecordColorObject;
	points?: Vector3Point[];
}

export interface LayerRecordText {
	name?: string;
	text?: string;
	enabled?: boolean;
	position?: Vector3Point;
	metadata?: { labelKind?: string };
}

export interface LayerHostRecord {
	lines: LayerRecordLine[];
	texts: LayerRecordText[];
}

export type LayerRecordResult = LayerHostRecord | { error: string } | null;

export interface StarProjectionPoint {
	id: string;
	alt: number;
	az: number;
	mag: number;
}

export interface ResolvedLayerRequest {
	date: string;
	time: string;
	zone: string;
	lat: number;
	lon: number;
	name?: string;
	pos?: string;
	hsys: number;
}

export interface Su28StarEntry {
	type?: string;
	ra?: number | string;
}

export interface BeidouStarEntry {
	id: string;
	nameZh?: string;
	lon: number;
}

export const NOTE_STYLE: React.CSSProperties = {
	padding: "8px 10px",
	borderRadius: 6,
	fontSize: 11,
	background: "var(--xy-surface)",
	border: "1px dashed var(--xy-border-strong)",
	color: "var(--xy-text-secondary)",
};

export const HINT_STYLE: React.CSSProperties = {
	fontSize: 10.5,
	color: "var(--xy-warning)",
	marginTop: 2,
};

/** toSkyVector 的逆变换：3D 向量 → 视高度/方位（度）。 */
export function skyVectorToAltAz(vec: Vector3Point): { alt: number; az: number } {
	const r = Math.sqrt(vec.x * vec.x + vec.y * vec.y + vec.z * vec.z) || 1;
	const alt = Math.asin(clamp(vec.y / r, -1, 1)) * 180 / Math.PI;
	const az = normalizeDegrees(Math.atan2(vec.x, vec.z) * 180 / Math.PI + 180);
	return { alt: Number.isFinite(alt) ? alt : 0, az };
}

/** 天顶等距投影：天顶居中、地平圈 = 外圈半径、北向上；alt/az → 屏幕坐标。 */
export function skyToScreen(alt: number, az: number, radius: number): ScreenPoint {
	const r = radius * (90 - clamp(Number(alt) || 0, -90, 90)) / 90;
	const rad = degToRad(Number(az) || 0);
	return { x: Math.sin(rad) * r, y: -Math.cos(rad) * r };
}

export function resolveRequest(props: PlanetariumLayersPanelProps): ResolvedLayerRequest {
	const cp = props.chartParams || {};
	const fields = props.fields || {};
	const lat = cp.latitude !== undefined ? cp.latitude : (fields.lat?.value ?? 39.9042);
	const lon = cp.longitude !== undefined ? cp.longitude : (fields.lon?.value ?? 116.4074);
	const date = cp.date || (typeof fields.date?.value === "string" ? fields.date.value : "2026-10-07");
	const time = cp.time || (typeof fields.time?.value === "string" ? fields.time.value : "12:00:00");
	const zone = cp.zone || (typeof fields.zone?.value === "string" ? fields.zone.value : "+08:00");
	return {
		date: String(date).replace(/\//g, "-"),
		time: String(time),
		zone: String(zone),
		lat: Number(lat),
		lon: Number(lon),
		name: cp.name,
		pos: cp.pos,
		hsys: Number(cp.hsys ?? fields.hsys?.value ?? 1),
	};
}

export function formatDeg(value: unknown, digits = 2): string {
	const n = Number(value);
	return Number.isFinite(n) ? `${n.toFixed(digits)}°` : "--";
}

export function layerColor(line: LayerRecordLine): string {
	const color = line.color;
	const alpha = line.alpha === undefined ? 1 : line.alpha;
	if (Array.isArray(color)) {
		return `rgba(${Math.round(color[0] * 255)},${Math.round(color[1] * 255)},${Math.round(color[2] * 255)},${alpha})`;
	}
	if (color && typeof color === "object") {
		return `rgba(${Math.round(color.r * 255)},${Math.round(color.g * 255)},${Math.round(color.b * 255)},${alpha})`;
	}
	return `rgba(200,214,236,${alpha})`;
}
