// planetariumMath.ts - Mathematical calculations and coordinate transformations for Planetarium
import { meanObliquityDeg, localSiderealDeg, degToRad, radToDeg, normalizeDegrees, clamp, type ObserverLocation } from './planetariumProjection';
import { CALIB_BLEND_MS, SU28_SEQUENCE } from './planetariumConstants';
import type { CelestialItem, NumericInput, ObserverDataInfo, PlanetariumFields, PlanetariumSceneData } from './planetariumTypes';

export interface Vector3Like {
	x: number;
	y: number;
	z: number;
	length?: () => number;
	normalize?: () => Vector3Like;
	clone?: () => Vector3Like;
}

export { degToRad, radToDeg, normalizeDegrees, clamp };

export function normalizeAzimuth(azimuth: NumericInput): number {
	return ((Number(azimuth) || 0) + 180) % 360;
}

export function nowMs(): number {
	if (typeof performance !== 'undefined' && performance && performance.now) {
		return performance.now();
	}
	return Date.now();
}

export function shortestArcDeg(a: number | string): number {
	return ((((Number(a) || 0) + 540) % 360) + 360) % 360 - 180;
}

export function calibBlendFactor(src: { _blendAt?: number } | null | undefined, now: number): number {
	if (!src || !Number.isFinite(src._blendAt)) { return 0; }
	const k = 1 - (now - (src._blendAt as number)) / CALIB_BLEND_MS;
	return k > 0 ? (k < 1 ? k : 1) : 0;
}

export function starTemperatureColor(
	star: { colorTemperature?: number | null } | null | undefined,
	brightness: number,
): { r: number; g: number; b: number } {
	const kelvin = Number(star && star.colorTemperature);
	if (!Number.isFinite(kelvin) || kelvin <= 0) {
		return {
			r: 0.58 + brightness * 0.34,
			g: 0.66 + brightness * 0.22,
			b: 0.86 + brightness * 0.1,
		};
	}
	const t = clamp(kelvin, 2800, 14000);
	const warm = clamp((6500 - t) / 3700, 0, 1);
	const cool = clamp((t - 6500) / 7500, 0, 1);
	return {
		r: clamp(0.82 + warm * 0.18 - cool * 0.08, 0.52, 1),
		g: clamp(0.82 + warm * 0.06 + cool * 0.05, 0.52, 1),
		b: clamp(0.86 - warm * 0.34 + cool * 0.14, 0.48, 1),
	};
}

export function inverseRefractionDeg(apparentAltDeg: number | string): number {
	const h = Number(apparentAltDeg);
	if (!Number.isFinite(h) || h < -1) { return 0; }
	let rArcmin = 1 / Math.tan(degToRad(h + 7.31 / (h + 4.4)));
	rArcmin *= (1000 / 1010) * (283 / (273 + 20));
	return Math.max(0, rArcmin) / 60;
}

export function skyDirectionFromVector(vec: Vector3Like | null | undefined): { altitudeAppa: number; azimuth: number } | null {
	if (!vec) { return null; }
	const n = vec.length && vec.normalize && vec.length() > 1e-9 ? vec.normalize() : vec;
	const alt = radToDeg(Math.asin(clamp(n.y, -1, 1)));
	const azScene = normalizeDegrees(radToDeg(Math.atan2(n.x, n.z)));
	const azimuth = normalizeDegrees(azScene + 180);
	return { altitudeAppa: alt, azimuth };
}

export function horizontalToEquatorial(
	altitudeAppa: number | string,
	azimuth: number | string,
	jd: number | string,
	observer: ObserverLocation | null | undefined,
	applyRefraction: boolean = true
): { ra: number; decl: number } | null {
	if (!Number.isFinite(Number(altitudeAppa)) || !Number.isFinite(Number(azimuth)) || !Number.isFinite(Number(jd))) {
		return null;
	}
	const obs = observer || {};
	const lat = degToRad(obs.lat || 0);
	const altTrue = applyRefraction ? (Number(altitudeAppa) - inverseRefractionDeg(altitudeAppa)) : Number(altitudeAppa);
	const alt = degToRad(altTrue);
	const standardAz = degToRad(normalizeDegrees(Number(azimuth) - 180));
	const sinDec = Math.sin(lat) * Math.sin(alt) + Math.cos(lat) * Math.cos(alt) * Math.cos(standardAz);
	const dec = Math.asin(clamp(sinDec, -1, 1));
	const cosDec = Math.cos(dec);
	const sinHa = (Math.abs(cosDec) < 1e-9) ? 0 : (-Math.sin(standardAz) * Math.cos(alt) / cosDec);
	const cosHa = (Math.abs(cosDec) < 1e-9 || Math.abs(Math.cos(lat)) < 1e-9)
		? 1
		: ((Math.sin(alt) - Math.sin(lat) * Math.sin(dec)) / (Math.cos(lat) * cosDec));
	const ha = Math.atan2(clamp(sinHa, -1, 1), clamp(cosHa, -1, 1));
	const lst = localSiderealDeg(Number(jd), Number(obs.lon || 0));
	const ra = normalizeDegrees(lst - radToDeg(ha));
	return { ra, decl: radToDeg(dec) };
}

export function equatorialToEcliptic(
	ra: number | string,
	decl: number | string,
	jd: number | string
): { lon: number; lat: number } | null {
	if (!Number.isFinite(Number(ra)) || !Number.isFinite(Number(decl))) { return null; }
	const eps = degToRad(Number.isFinite(Number(jd)) ? meanObliquityDeg(Number(jd)) : 23.4392911);
	const raR = degToRad(ra);
	const decR = degToRad(decl);
	const sinLat = Math.sin(decR) * Math.cos(eps) - Math.cos(decR) * Math.sin(eps) * Math.sin(raR);
	const lat = Math.asin(clamp(sinLat, -1, 1));
	const y = Math.sin(raR) * Math.cos(eps) + Math.tan(decR) * Math.sin(eps);
	const x = Math.cos(raR);
	const lon = Math.atan2(y, x);
	return { lon: normalizeDegrees(radToDeg(lon)), lat: radToDeg(lat) };
}

export function angularSeparationDeg(a: Vector3Like | null | undefined, b: Vector3Like | null | undefined): number | null {
	if (!a || !b) { return null; }
	const na = a.normalize ? a.normalize() : a;
	const nb = b.normalize ? b.normalize() : b;
	const dot = clamp(na.x * nb.x + na.y * nb.y + na.z * nb.z, -1, 1);
	return radToDeg(Math.acos(dot));
}

export function parseGeoDegree(value: NumericInput | unknown): number | null {
	if (value === undefined || value === null || value === '') {
		return null;
	}
	if (typeof value === 'number' && Number.isFinite(value)) {
		return value;
	}
	const text = `${value}`.trim().toLowerCase();
	const direct = Number(text);
	if (Number.isFinite(direct)) {
		return direct;
	}
	const sign = /[ws]/.test(text) ? -1 : 1;
	const parts = text.replace(/[nsew]/g, ' ').trim().split(/[^0-9.]+/).filter(Boolean).map(Number);
	if (!parts.length || !Number.isFinite(parts[0])) {
		return null;
	}
	return sign * (Math.abs(parts[0]) + (Number(parts[1]) || 0) / 60 + (Number(parts[2]) || 0) / 3600);
}

export function observerFromFields(
	fields: PlanetariumFields | null | undefined,
	data: Pick<PlanetariumSceneData, 'observer'> | null | undefined,
): { lat: number; lon: number } {
	const observer: ObserverDataInfo = data && data.observer ? data.observer : {};
	const firstGeo = (...values: unknown[]): number => {
		for (let i = 0; i < values.length; i += 1) {
			const parsed = parseGeoDegree(values[i]);
			if (parsed !== null && parsed !== undefined && Number.isFinite(parsed)) {
				return parsed;
			}
		}
		return 0;
	};
	const lat = firstGeo(
		fields && fields.gpsLat ? fields.gpsLat.value : null,
		observer.gpsLat,
		fields && fields.lat ? fields.lat.value : null,
		observer.lat,
	);
	const lon = firstGeo(
		fields && fields.gpsLon ? fields.gpsLon.value : null,
		observer.gpsLon,
		fields && fields.lon ? fields.lon.value : null,
		observer.lon,
	);
	return { lat, lon };
}

export function observerFromData(observer: ObserverDataInfo | null | undefined): { lat: number; lon: number; jd: number | undefined } {
	const src: ObserverDataInfo = observer || {};
	const firstGeo = (...values: unknown[]): number => {
		for (let i = 0; i < values.length; i += 1) {
			const parsed = parseGeoDegree(values[i]);
			if (parsed !== null && parsed !== undefined && Number.isFinite(parsed)) {
				return parsed;
			}
		}
		return 0;
	};
	return {
		lat: firstGeo(src.gpsLat, src.lat),
		lon: firstGeo(src.gpsLon, src.lon),
		jd: src.jd,
	};
}

export function cameraRotationForDirection(direction: Vector3Like): { x: number; y: number } {
	const cloned = direction.clone ? direction.clone() : direction;
	const dir = cloned.normalize ? cloned.normalize() : cloned;
	return {
		x: -Math.asin(clamp(dir.y, -1, 1)),
		y: Math.atan2(dir.x, dir.z),
	};
}

export function easeInOutCubic(t: number): number {
	const v = clamp(t, 0, 1);
	return v < 0.5 ? 4 * v * v * v : 1 - Math.pow(-2 * v + 2, 3) / 2;
}

export function lerpNumber(a: number, b: number, t: number): number {
	return a + (b - a) * t;
}

export function formatDeg(val: NumericInput): string {
	if (val === undefined || val === null || val === '' || Number.isNaN(Number(val))) {
		return '--';
	}
	return `${Math.round(Number(val) * 1000) / 1000}°`;
}

export function formatNumber(val: NumericInput, digits: number = 3, suffix: string = ''): string {
	if (val === undefined || val === null || val === '' || Number.isNaN(Number(val))) {
		return '--';
	}
	const factor = Math.pow(10, digits);
	return `${Math.round(Number(val) * factor) / factor}${suffix}`;
}

export function su28SequenceIndex(item: Pick<CelestialItem, 'name' | 'displayName' | 'id'> | null | undefined): number {
	const raw = String((item && (item.name || item.displayName || item.id)) || '').trim();
	if (!raw) { return -1; }
	let i = SU28_SEQUENCE.indexOf(raw);
	if (i < 0) { i = SU28_SEQUENCE.indexOf(raw.replace(/宿$/, '')); }
	if (i < 0) { i = SU28_SEQUENCE.indexOf(raw[0]); }
	return i;
}

// 脚下补地（见 PlanetariumRenderer.createNadirCap）：地平下 NADIR_FADE_TOP 起渐显，到 NADIR_SOLID_FROM 已不透明（盖过全景下沿 -72°）
export const NADIR_FADE_TOP = -62;
export const NADIR_SOLID_FROM = -74;
// 补地贴图取全景照片的哪一块（贴图坐标，照片上方为 0）：近处地面中段的一块方形
// （照片 4096×1024：横 0.08 ≈ 328 像素、竖 0.32 ≈ 328 像素），碟的边缘对到这块的边
export const NADIR_PATCH = { u: 0.5, v: 0.82, du: 0.04, dv: 0.16 } as const;
