// Pure celestial-coordinate projection helpers for the planetarium.
//
// IMPORTANT: this module must stay free of any BABYLON / DOM dependency so it
// can be unit-tested in node/vitest. PlanetariumBabylon.tsx imports these and is
// the ONLY place that turns the returned alt/az into 3D vectors.

import type { SkyCoordPoint } from './planetariumTypes';

const REFRACTION_PRESSURE_MBAR = 1000; // matches backend azalt press
const REFRACTION_TEMP_C = 20; // matches backend azalt temp

export interface EquatorialCoord {
	ra: number;
	decl: number;
}

export interface HorizontalCoord {
	altitudeTrue: number;
	altitudeAppa: number;
	azimuth: number;
}

export interface ObserverLocation {
	lat?: number;
	lon?: number;
	height?: number;
}

export interface PrecessionAngles {
	zeta: number;
	z: number;
	theta: number;
}

export interface RiseTransitSetResult {
	transitJd: number;
	riseJd?: number;
	setJd?: number;
	circumpolar?: boolean;
	neverRises?: boolean;
}

export function degToRad(deg: number | string): number {
	return (Number(deg) || 0) * Math.PI / 180;
}

export function radToDeg(rad: number | string): number {
	return (Number(rad) || 0) * 180 / Math.PI;
}

export function clamp(value: number, min: number, max: number): number {
	return Math.max(min, Math.min(max, value));
}

export function normalizeDegrees(deg: number | string): number {
	return ((Number(deg) % 360) + 360) % 360;
}

// Greenwich Mean Sidereal Time (degrees), IAU 1982 polynomial.
function gmstDegrees(jd: number): number {
	const d = Number(jd) - 2451545.0;
	const t = d / 36525;
	return normalizeDegrees(
		280.46061837
		+ 360.98564736629 * d
		+ 0.000387933 * t * t
		- (t * t * t) / 38710000,
	);
}

// Mean obliquity of the ecliptic (degrees), IAU 1980
function meanObliquityDeg(jd: number): number {
	const t = (Number(jd) - 2451545.0) / 36525;
	const seconds = 23 * 3600 + 26 * 60 + 21.448
		- 46.8150 * t
		- 0.00059 * t * t
		+ 0.001813 * t * t * t;
	return seconds / 3600;
}

// Nutation in longitude Δψ (degrees), Meeus low-accuracy.
function nutationLongitudeDeg(jd: number): number {
	const t = (Number(jd) - 2451545.0) / 36525;
	const omega = degToRad(125.04452 - 1934.136261 * t);
	const lSun = degToRad(280.4665 + 36000.7698 * t);
	const lMoon = degToRad(218.3165 + 481267.8813 * t);
	const arcsec = -17.20 * Math.sin(omega)
		- 1.32 * Math.sin(2 * lSun)
		- 0.23 * Math.sin(2 * lMoon)
		+ 0.21 * Math.sin(2 * omega);
	return arcsec / 3600;
}

// Apparent sidereal time (degrees) = GMST + equation of the equinoxes.
function apparentSiderealDegrees(jd: number): number {
	const eps = degToRad(meanObliquityDeg(jd));
	const eqEquinoxes = nutationLongitudeDeg(jd) * Math.cos(eps);
	return normalizeDegrees(gmstDegrees(jd) + eqEquinoxes);
}

// Atmospheric refraction (degrees) to add to a TRUE/geometric altitude.
function atmosphericRefractionDeg(trueAltDeg: number): number {
	const alt = Number(trueAltDeg);
	if (!Number.isFinite(alt) || alt < -1) {
		return 0;
	}
	const arg = alt + 10.3 / (alt + 5.11);
	let rArcmin = 1.02 / Math.tan(degToRad(arg));
	rArcmin *= (REFRACTION_PRESSURE_MBAR / 1010) * (283 / (273 + REFRACTION_TEMP_C));
	return Math.max(0, rArcmin) / 60;
}

// Ecliptic (lon/lat, degrees) -> equatorial (ra/decl, degrees)
function eclipticToEquatorial(lon: number, lat = 0, jd?: number): EquatorialCoord | null {
	if (!Number.isFinite(Number(lon)) || !Number.isFinite(Number(lat))) {
		return null;
	}
	const obliquity = degToRad(Number.isFinite(Number(jd)) ? meanObliquityDeg(Number(jd)) : 23.4392911);
	const lonRad = degToRad(lon);
	const latRad = degToRad(lat);
	const sinDec = Math.sin(latRad) * Math.cos(obliquity)
		+ Math.cos(latRad) * Math.sin(obliquity) * Math.sin(lonRad);
	const dec = Math.asin(clamp(sinDec, -1, 1));
	const y = Math.sin(lonRad) * Math.cos(obliquity) - Math.tan(latRad) * Math.sin(obliquity);
	const x = Math.cos(lonRad);
	const ra = Math.atan2(y, x);
	return {
		ra: normalizeDegrees(radToDeg(ra)),
		decl: radToDeg(dec),
	};
}

// Galactic (l,b in degrees) -> equatorial (ra/decl in degrees).
function galacticToEquatorial(l: number, b: number): EquatorialCoord {
	const ap = degToRad(192.85948), dp = degToRad(27.12825), lN = degToRad(122.93192);
	const lr = degToRad(l), br = degToRad(b);
	const sinDec = Math.sin(dp) * Math.sin(br) + Math.cos(dp) * Math.cos(br) * Math.cos(lN - lr);
	const dec = Math.asin(clamp(sinDec, -1, 1));
	const y = Math.cos(br) * Math.sin(lN - lr);
	const x = Math.cos(dp) * Math.sin(br) - Math.sin(dp) * Math.cos(br) * Math.cos(lN - lr);
	const ra = ap + Math.atan2(y, x);
	return { ra: normalizeDegrees(radToDeg(ra)), decl: radToDeg(dec) };
}

// ── 岁差:J2000 平赤道 → 当日平赤道 (IAU 1976 系数) ──────────────────────────────────
function precessionAnglesJ2000ToDate(jd: number): PrecessionAngles {
	const T = (Number(jd) - 2451545.0) / 36525;
	const zeta = (2306.2181 * T + 0.30188 * T * T + 0.017998 * T * T * T) / 3600;
	const z = (2306.2181 * T + 1.09468 * T * T + 0.018203 * T * T * T) / 3600;
	const theta = (2004.3109 * T - 0.42665 * T * T - 0.041833 * T * T * T) / 3600;
	return { zeta, z, theta };
}

// 3×3 旋转矩阵(行主序 9 元素)
function precessionMatrixJ2000ToDate(jd: number): number[] {
	const a = precessionAnglesJ2000ToDate(jd);
	const cz = Math.cos(degToRad(a.zeta)), sz = Math.sin(degToRad(a.zeta));
	const cZ = Math.cos(degToRad(a.z)), sZ = Math.sin(degToRad(a.z));
	const ct = Math.cos(degToRad(a.theta)), st = Math.sin(degToRad(a.theta));
	return [
		cz * ct * cZ - sz * sZ, -sz * ct * cZ - cz * sZ, -st * cZ,
		cz * ct * sZ + sz * cZ, -sz * ct * sZ + cz * cZ, -st * sZ,
		cz * st, -sz * st, ct,
	];
}

function applyPrecessionMatrixInto(
	m: number[],
	ra: number,
	decl: number,
	out: EquatorialCoord,
): EquatorialCoord {
	const raR = degToRad(ra);
	const decR = degToRad(decl);
	const cd = Math.cos(decR);
	const x = cd * Math.cos(raR);
	const y = cd * Math.sin(raR);
	const zz = Math.sin(decR);
	const x2 = m[0] * x + m[1] * y + m[2] * zz;
	const y2 = m[3] * x + m[4] * y + m[5] * zz;
	const z2 = m[6] * x + m[7] * y + m[8] * zz;
	out.ra = normalizeDegrees(radToDeg(Math.atan2(y2, x2)));
	out.decl = radToDeg(Math.asin(clamp(z2, -1, 1)));
	return out;
}

function precessJ2000ToDate(ra: number, decl: number, jd: number): EquatorialCoord | null {
	if (!Number.isFinite(Number(ra)) || !Number.isFinite(Number(decl)) || !Number.isFinite(Number(jd))) {
		return null;
	}
	return applyPrecessionMatrixInto(precessionMatrixJ2000ToDate(jd), Number(ra), Number(decl), { ra: 0, decl: 0 });
}

function isJ2000Item(item: SkyCoordPoint | null | undefined): boolean {
	return !!item && (item.epoch === 'J2000' || item.kind === 'catalogStar' || (item.raJ2000 !== undefined && item.raJ2000 !== null && Number.isFinite(Number(item.raJ2000))));
}

// Equatorial (ra/decl) -> horizontal (alt/az)
function equatorialToHorizontal(
	ra: number,
	decl: number,
	jd: number,
	observer?: ObserverLocation,
	applyRefraction = true,
): HorizontalCoord | null {
	if (!Number.isFinite(Number(ra)) || !Number.isFinite(Number(decl)) || !Number.isFinite(Number(jd))) {
		return null;
	}
	const obs = observer || {};
	const lat = degToRad(obs.lat || 0);
	const dec = degToRad(decl);
	const lst = normalizeDegrees(apparentSiderealDegrees(jd) + Number(obs.lon || 0));
	const ha = degToRad(normalizeDegrees(lst - Number(ra)));
	const sinAlt = Math.sin(dec) * Math.sin(lat) + Math.cos(dec) * Math.cos(lat) * Math.cos(ha);
	const alt = Math.asin(clamp(sinAlt, -1, 1));
	const az = Math.atan2(
		-Math.sin(ha),
		Math.tan(dec) * Math.cos(lat) - Math.sin(lat) * Math.cos(ha),
	);
	const standardAz = normalizeDegrees(radToDeg(az));
	const trueAltDeg = radToDeg(alt);
	const apparentAltDeg = applyRefraction ? (trueAltDeg + atmosphericRefractionDeg(trueAltDeg)) : trueAltDeg;
	return {
		altitudeTrue: trueAltDeg,
		altitudeAppa: apparentAltDeg,
		azimuth: normalizeDegrees(standardAz + 180),
	};
}

export interface ProjectedHorizontalFields {
	ra?: number;
	decl?: number;
	raJ2000?: number;
	declJ2000?: number;
	epoch?: string;
	altitudeTrue?: number;
	altitudeAppa?: number;
	azimuth?: number;
	visible?: boolean;
	horizonState?: string;
}

function projectedEquatorialItem<T extends SkyCoordPoint>(
	item: T,
	jd: number,
	observer?: ObserverLocation,
	applyRefraction = true,
): T & ProjectedHorizontalFields {
	let ra: number | string | null | undefined = item && item.ra;
	let decl: number | string | null | undefined = item && item.decl;
	let j2000: { raJ2000: number; declJ2000: number } | null = null;
	if (isJ2000Item(item) && Number.isFinite(Number(jd))) {
		const baseRa = item.raJ2000 !== undefined && item.raJ2000 !== null && Number.isFinite(Number(item.raJ2000)) ? Number(item.raJ2000) : Number(ra);
		const baseDecl = item.declJ2000 !== undefined && item.declJ2000 !== null && Number.isFinite(Number(item.declJ2000)) ? Number(item.declJ2000) : Number(decl);
		const p = precessJ2000ToDate(baseRa, baseDecl, jd);
		if (p) {
			j2000 = { raJ2000: baseRa, declJ2000: baseDecl };
			ra = p.ra;
			decl = p.decl;
		}
	}
	if ((!Number.isFinite(Number(ra)) || !Number.isFinite(Number(decl))) && item && item.lon !== undefined && item.lon !== null) {
		const eq = eclipticToEquatorial(Number(item.lon), Number(item.lat) || 0, jd);
		if (eq) {
			ra = eq.ra;
			decl = eq.decl;
		}
	}
	const raNum = Number(ra);
	const declNum = Number(decl);
	const pos = equatorialToHorizontal(raNum, declNum, jd, observer, applyRefraction);
	if (!pos) {
		return item as T & ProjectedHorizontalFields;
	}
	return {
		...item,
		...(j2000 ? { ...j2000, epoch: 'date' } : {}),
		ra: raNum,
		decl: declNum,
		...pos,
		visible: pos.altitudeAppa > 0,
		horizonState: pos.altitudeAppa > 0 ? '可见' : '地平线下',
	};
}

function localSiderealDeg(jd: number, lon: number): number {
	return normalizeDegrees(apparentSiderealDegrees(jd) + Number(lon || 0));
}

function hourAngleDeg(jd: number, lon: number, ra: number): number {
	return normalizeDegrees(localSiderealDeg(jd, lon) - Number(ra));
}

function riseTransitSet(
	ra: number,
	decl: number,
	jd: number,
	observer?: ObserverLocation,
	h0 = -0.5667,
): RiseTransitSetResult {
	const lat = degToRad((observer && observer.lat) || 0);
	const dec = degToRad(Number(decl));
	const lst = localSiderealDeg(jd, (observer && observer.lon) || 0);
	const ha = normalizeDegrees(lst - Number(ra));
	const haS = (ha > 180 ? ha - 360 : ha);
	const transitJd = jd + (-haS / 360.98564736629);
	const cosH = (Math.sin(degToRad(h0)) - Math.sin(lat) * Math.sin(dec)) / (Math.cos(lat) * Math.cos(dec));
	if (cosH < -1) { return { transitJd, circumpolar: true }; }
	if (cosH > 1) { return { transitJd, neverRises: true }; }
	const H = radToDeg(Math.acos(clamp(cosH, -1, 1)));
	const dt = H / 360.98564736629;
	return { transitJd, riseJd: transitJd - dt, setJd: transitJd + dt };
}

function sunEclipticLongitude(jd: number): number {
	const T = (Number(jd) - 2451545.0) / 36525;
	const L0 = normalizeDegrees(280.46646 + 36000.76983 * T + 0.0003032 * T * T);
	const M = degToRad(normalizeDegrees(357.52911 + 35999.05029 * T - 0.0001537 * T * T));
	const C = (1.914602 - 0.004817 * T - 0.000014 * T * T) * Math.sin(M)
		+ (0.019993 - 0.000101 * T) * Math.sin(2 * M)
		+ 0.000289 * Math.sin(3 * M);
	return normalizeDegrees(L0 + C);
}

export {
	gmstDegrees,
	meanObliquityDeg,
	nutationLongitudeDeg,
	apparentSiderealDegrees,
	atmosphericRefractionDeg,
	eclipticToEquatorial,
	galacticToEquatorial,
	precessionAnglesJ2000ToDate,
	precessionMatrixJ2000ToDate,
	applyPrecessionMatrixInto,
	precessJ2000ToDate,
	isJ2000Item,
	equatorialToHorizontal,
	projectedEquatorialItem,
	localSiderealDeg,
	hourAngleDeg,
	riseTransitSet,
	sunEclipticLongitude,
};
