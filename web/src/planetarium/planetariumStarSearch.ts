// Pure, BABYLON-free helpers for: (1) picking the nearest star to a click ray,
// (2) building a name index and searching stars by name — like mature planetarium software.

import { STAR_PROPER_NAMES, type StarProperNameRecord } from './planetariumStarNames';
import type { CelestialItem } from './planetariumTypes';

export interface Point3D {
	x: number;
	y: number;
	z: number;
	star?: CelestialItem;
}

export interface StarIndexEntry {
	star: CelestialItem;
	label: string;
	zh: string | null;
	proper: string | null;
	mag: number;
	haystack: string;
}

export interface StarSearchIndex {
	byKey: Map<string, CelestialItem>;
	entries: StarIndexEntry[];
}

function norm3(x: number, y: number, z: number): [number, number, number] | null {
	const m = Math.sqrt(x * x + y * y + z * z);
	if (!(m > 0)) {
		return null;
	}
	return [x / m, y / m, z / m];
}

// Angle (degrees) between two 3D vectors.
function angleBetweenDeg(ax: number, ay: number, az: number, bx: number, by: number, bz: number): number {
	const a = norm3(ax, ay, az);
	const b = norm3(bx, by, bz);
	if (!a || !b) {
		return 180;
	}
	let dot = a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
	dot = Math.max(-1, Math.min(1, dot));
	return Math.acos(dot) * 180 / Math.PI;
}

// Find the point whose direction from the ray origin is closest (smallest angle) to the
// ray direction, within maxAngleDeg and in front of the camera. points: [{x,y,z, ...meta}].
export function nearestPointToRay<T extends Point3D>(
	origin: { x: number; y: number; z: number },
	dir: { x: number; y: number; z: number },
	points: T[],
	maxAngleDeg?: number,
): (T & { _angleDeg: number }) | null {
	if (!origin || !dir || !points || !points.length) {
		return null;
	}
	const d = norm3(dir.x, dir.y, dir.z);
	if (!d) {
		return null;
	}
	const limit = Number.isFinite(maxAngleDeg) ? (maxAngleDeg as number) : 2.5;
	let best: T | null = null;
	let bestAng = limit;
	for (let i = 0; i < points.length; i += 1) {
		const p = points[i];
		const vx = p.x - origin.x;
		const vy = p.y - origin.y;
		const vz = p.z - origin.z;
		// in front of camera (same hemisphere as the ray)
		if (vx * d[0] + vy * d[1] + vz * d[2] <= 0) {
			continue;
		}
		const ang = angleBetweenDeg(vx, vy, vz, d[0], d[1], d[2]);
		if (ang < bestAng) {
			bestAng = ang;
			best = p;
		}
	}
	if (best) {
		return { ...best, _angleDeg: bestAng };
	}
	return null;
}

function pushKey(map: Map<string, CelestialItem>, key: string | number | null | undefined | false, star: CelestialItem): void {
	if (!key) {
		return;
	}
	const k = `${key}`.trim().toLowerCase();
	if (k && !map.has(k)) {
		map.set(k, star);
	}
}

// Build a search index over the star catalog: exact-key map + an ordered entry list
export function buildStarIndex(
	catalog: ReadonlyArray<CelestialItem>,
	properNames?: Record<string, StarProperNameRecord>,
): StarSearchIndex {
	const names = properNames || STAR_PROPER_NAMES || {};
	const byKey = new Map<string, CelestialItem>();
	const entries: StarIndexEntry[] = [];
	(catalog || []).forEach((star) => {
		if (!star) {
			return;
		}
		const hr = star.id ? `${star.id}`.replace(/^bsc5-/i, '') : '';
		const proper = (star.id && names[star.id]) || (hr && names[`HR${hr}`]) || (hr && names[hr]) || null;
		const zh = proper && proper.zh ? proper.zh : null;
		const en = proper && proper.proper ? proper.proper : null;
		[star.name, star.bayer, star.flamsteed, star.id, hr && `HR ${hr}`, hr && `HR${hr}`, en, zh, star.constellation]
			.forEach((k) => pushKey(byKey, k, star));
		const label = zh ? `${zh}${en ? ` ${en}` : ''}` : (en || star.name || star.id || '');
		entries.push({
			star,
			label,
			zh,
			proper: en,
			mag: Number.isFinite(Number(star.mag)) ? Number(star.mag) : 99,
			haystack: [star.name, star.bayer, star.flamsteed, star.id, hr, en, zh, star.constellation]
				.filter(Boolean).join(' ').toLowerCase(),
		});
	});
	entries.sort((a, b) => a.mag - b.mag);
	return { byKey, entries };
}

// Resolve a query to a single star: exact key, then brightest prefix, then brightest substring.
export function findStarByName(index: StarSearchIndex | null | undefined, query: string): CelestialItem | null {
	if (!index || !query) {
		return null;
	}
	const q = `${query}`.trim().toLowerCase();
	if (!q) {
		return null;
	}
	const exact = index.byKey.get(q);
	if (exact) {
		return exact;
	}
	const pre = index.entries.find((e) => e.haystack.startsWith(q) || (e.label && `${e.label}`.toLowerCase().startsWith(q)));
	if (pre) {
		return pre.star;
	}
	const sub = index.entries.find((e) => e.haystack.indexOf(q) >= 0);
	return sub ? sub.star : null;
}

// Look up a star's proper/Chinese name ({zh, proper}) by HR id, or null.
function starProperName(
	star: Pick<CelestialItem, 'id'> | null | undefined,
	properNames?: Record<string, StarProperNameRecord>,
): StarProperNameRecord | null {
	const names = properNames || STAR_PROPER_NAMES || {};
	if (!star) {
		return null;
	}
	const hr = star.id ? `${star.id}`.replace(/^bsc5-/i, '') : '';
	return (star.id && names[star.id]) || (hr && names[`HR${hr}`]) || (hr && names[hr]) || null;
}

// Display label like "织女一 Vega" for named stars, else null
export function starDisplayLabel(
	star: Pick<CelestialItem, 'id'> | null | undefined,
	properNames?: Record<string, StarProperNameRecord>,
): string | null {
	const p = starProperName(star, properNames);
	if (!p) {
		return null;
	}
	if (p.zh) {
		return p.proper ? `${p.zh} ${p.proper}` : p.zh;
	}
	return p.proper || null;
}

// Autocomplete suggestions (brightest-first), for the search dropdown.
export function suggestStars(
	index: StarSearchIndex | null | undefined,
	query: string,
	limit?: number,
): StarIndexEntry[] {
	if (!index || !index.entries) {
		return [];
	}
	const q = `${query || ''}`.trim().toLowerCase();
	const cap = Number.isFinite(limit) ? (limit as number) : 8;
	if (!q) {
		return [];
	}
	const out: StarIndexEntry[] = [];
	for (let i = 0; i < index.entries.length && out.length < cap; i += 1) {
		const e = index.entries[i];
		if (e.haystack.indexOf(q) >= 0 || (e.label && `${e.label}`.toLowerCase().indexOf(q) >= 0)) {
			out.push(e);
		}
	}
	return out;
}
