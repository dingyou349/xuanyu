// Galactic equator & Milky Way bands, Three Enclosures (Sanyuan), Chinese asterisms (312),
// planet trails, Western constellation lines/bounds, bright star names, precession circle, and analemma.

import SANYUAN_WALLS from "../../data/sanyuanWalls.json";
import CONSTELLATION_LINES from "../../data/constellationLines.json";
import CONSTELLATION_BOUNDS from "../../data/constellationBounds.json";
import CHINESE_ASTERISMS from "../../data/chineseAsterisms.json";
import { rareSafeCanvasText } from "../../platform/rareChars";
import {
	eclipticToEquatorial,
	equatorialToHorizontal,
	galacticToEquatorial,
	meanObliquityDeg,
	projectedEquatorialItem,
	sunEclipticLongitude,
} from "../planetariumProjection";
import { LINE_RADIUS, STAR_RADIUS } from "../planetariumConstants";
import { observerFromData } from "../planetariumMath";
import { starProperName } from "../planetariumFormatters";
import { requireBabylon, type BabylonTransformNode } from "../babylonTypes";
import type { CelestialItem, ObserverDataInfo, PlanetariumSceneData, SkyCoordPoint } from "../planetariumTypes";
import { asterismColor, getBodyColor, toSkyVector, type RendererHost } from "./rendererContext";

interface WallStar { ra?: number; decl?: number }
interface SanyuanWall { key: string; name: string; stars?: WallStar[] }
interface AsterismStar { ra?: number; decl?: number; mag?: number }
interface ChineseAsterism {
	name?: string;
	pinyin?: string;
	group?: string;
	symbol?: string;
	stars?: AsterismStar[];
	lines?: number[][];
}
interface ConstellationRecord {
	abbr?: string;
	lines?: Array<Array<{ ra?: number; decl?: number }>>;
}

export function createGalacticEquatorImpl(host: RendererHost, observer: ObserverDataInfo): BabylonTransformNode {
	const B = requireBabylon();
	const obs = observerFromData(observer);
	const jd = obs.jd || 2451545;
	const group = host.makeGroup("galactic-layer");
	const pts: SkyCoordPoint[] = [];
	for (let l = 0; l <= 360 + 1e-9; l += 3) {
		const e = galacticToEquatorial(l % 360, 0);
		pts.push(projectedEquatorialItem({ ra: e.ra, decl: e.decl, epoch: "J2000" }, jd, obs));
	}
	host.createLine("galactic-equator", pts, new B.Color3(0.7, 0.78, 0.95), 0.45, group, LINE_RADIUS + 8, true);
	return group;
}

export function createMilkyWayImpl(host: RendererHost, observer: ObserverDataInfo): BabylonTransformNode {
	const B = requireBabylon();
	const obs = observerFromData(observer);
	const jd = obs.jd || 2451545;
	const refr = host.refractionActive();
	const group = host.makeGroup("milkyway-layer");
	const HALF_WIDTH_DEG = 8;
	const STEPS = 11;
	const baseColor = new B.Color3(0.62, 0.7, 0.92);
	for (let s = 0; s < STEPS; s += 1) {
		const frac = STEPS > 1 ? s / (STEPS - 1) : 0.5;
		const b = (frac * 2 - 1) * HALF_WIDTH_DEG;
		const edge = Math.abs(b) / HALF_WIDTH_DEG;
		const alpha = 0.16 * Math.pow(Math.cos((edge * Math.PI) / 2), 1.4);
		if (alpha < 0.01) continue;
		const pts: SkyCoordPoint[] = [];
		for (let l = 0; l <= 360 + 1e-9; l += 3) {
			const e = galacticToEquatorial(l % 360, b);
			pts.push(projectedEquatorialItem({ ra: e.ra, decl: e.decl, epoch: "J2000" }, jd, obs, refr));
		}
		host.createLine(`milkyway-band-${s}`, pts, baseColor, alpha, group, LINE_RADIUS + 6, true);
	}
	return group;
}

export function createEnclosuresImpl(host: RendererHost, observer: ObserverDataInfo): BabylonTransformNode {
	const B = requireBabylon();
	const group = host.makeGroup("sanyuan-layer");
	const obs = observerFromData(observer);
	const jd = obs.jd || 2451545;
	const refr = host.refractionActive();
	const champagneGold = new B.Color3(0.91, 0.77, 0.48);
	const walls: SanyuanWall[] = ((SANYUAN_WALLS as { walls?: SanyuanWall[] })?.walls) || [];
	walls.forEach((wall) => {
		const stars = (wall.stars || []).filter((s) => Number.isFinite(Number(s.ra)) && Number.isFinite(Number(s.decl)));
		if (stars.length < 2) return;
		const pts = stars.map((s) => projectedEquatorialItem({ ra: s.ra, decl: s.decl, epoch: "J2000" }, jd, obs, refr));
		const line = host.createLine(`sanyuan-${wall.key}`, pts, champagneGold, 0.62, group, LINE_RADIUS + 38, true);
		if (line) line.metadata = { enclosure: wall.key };
		const label = host.createTextPlane(wall.name, 30, "#f5dda3", "rgba(0,0,0,0)");
		label.position = toSkyVector(pts[0], LINE_RADIUS + 44);
		label.parent = group;
		label.billboardMode = B.Mesh.BILLBOARDMODE_ALL;
		label.metadata = { labelKind: "enclosure" };
		host.registerProjectableMesh(label, { ra: stars[0].ra, decl: stars[0].decl, epoch: "J2000" }, LINE_RADIUS + 44);
	});
	return group;
}

export function ensureChineseAsterismsBuiltImpl(host: RendererHost): void {
	if (host._asterismsBuilt) return;
	host._asterismsBuilt = true;
	host.createChineseAsterisms(host.lastData?.observer || {});
	host.applyLayerVisibility();
}

export function createChineseAsterismsImpl(host: RendererHost, observer: ObserverDataInfo): BabylonTransformNode {
	const B = requireBabylon();
	const group = host.makeGroup("asterism-xingguan-layer");
	const obs = observerFromData(observer);
	const jd = obs.jd || 2451545;
	const refr = host.refractionActive();
	const radius = LINE_RADIUS + 26;
	const labelRadius = radius + 8;
	const asterisms: ChineseAsterism[] = ((CHINESE_ASTERISMS as { asterisms?: ChineseAsterism[] })?.asterisms) || [];
	asterisms.forEach((item, ai) => {
		const rawStars = item.stars || [];
		const stars = rawStars.filter((s) => Number.isFinite(Number(s.ra)) && Number.isFinite(Number(s.decl)));
		if (!stars.length) return;
		const color = asterismColor(item);
		(item.lines || []).forEach((seg, si) => {
			if (!Array.isArray(seg) || seg.length < 2) return;
			const a = rawStars[seg[0]];
			const b = rawStars[seg[1]];
			if (!a || !b || !Number.isFinite(Number(a.ra)) || !Number.isFinite(Number(a.decl)) || !Number.isFinite(Number(b.ra)) || !Number.isFinite(Number(b.decl))) return;
			const pts = [
				projectedEquatorialItem({ ra: a.ra, decl: a.decl, epoch: "J2000" }, jd, obs, refr),
				projectedEquatorialItem({ ra: b.ra, decl: b.decl, epoch: "J2000" }, jd, obs, refr),
			];
			const line = host.createLine(`asterism-xingguan-${ai}-${si}`, pts, color, 0.62, group, radius, true);
			if (line) line.metadata = { layerKey: "xingguan" };
		});
		let anchor = stars[0];
		let minMag = Number(stars[0].mag);
		stars.forEach((s) => {
			const m = Number(s.mag);
			if (Number.isFinite(m) && (!Number.isFinite(minMag) || m < minMag)) {
				minMag = m;
				anchor = s;
			}
		});
		const name = rareSafeCanvasText(item.name || item.pinyin || '');
		if (name) {
			const labelSrc = { ra: anchor.ra, decl: anchor.decl, epoch: "J2000" };
			const plane = host.createTextPlane(name, 24, "#dbe6f5", "rgba(0,0,0,0)");
			plane.position = toSkyVector(projectedEquatorialItem(labelSrc, jd, obs, refr), labelRadius);
			plane.parent = group;
			plane.billboardMode = B.Mesh.BILLBOARDMODE_ALL;
			plane.metadata = { labelKind: "xingguan", layerKey: "xingguan" };
			host.registerProjectableMesh(plane, labelSrc, labelRadius);
		}
	});
	return group;
}

export function createPlanetTrailsImpl(host: RendererHost, data: PlanetariumSceneData): BabylonTransformNode {
	const B = requireBabylon();
	const group = host.makeGroup("asterism-trails-layer");
	const obs = observerFromData(data?.observer);
	const jd = obs.jd || 2451545;
	const refr = host.refractionActive();
	const trails = data && Array.isArray(data.trails) ? data.trails : [];
	trails.forEach((trail, ti) => {
		const pointsRaw = trail && Array.isArray(trail.points) ? trail.points : [];
		const pts = pointsRaw
			.filter((p) => p && Number.isFinite(Number(p.ra)) && Number.isFinite(Number(p.decl)))
			.map((p) => projectedEquatorialItem({ ra: p.ra, decl: p.decl }, jd, obs, refr));
		if (pts.length < 2) return;
		const color = getBodyColor(trail.id) || new B.Color3(0.7, 0.78, 0.92);
		const line = host.createLine(`asterism-trail-${trail.id || ti}`, pts, color, 0.62, group, LINE_RADIUS + 6, true);
		if (line) line.metadata = { layerKey: "planetTrails", body: { displayName: trail.name || trail.id } };
	});
	return group;
}

export function createConstellationLinesImpl(host: RendererHost, observer: ObserverDataInfo): BabylonTransformNode {
	const B = requireBabylon();
	const group = host.makeGroup("constellation-line-layer");
	const obs = observerFromData(observer);
	const jd = obs.jd || 2451545;
	const refr = host.refractionActive();
	const coolSkyBlue = new B.Color3(0.56, 0.72, 0.95);
	const items: ConstellationRecord[] = ((CONSTELLATION_LINES as { constellations?: ConstellationRecord[] })?.constellations) || [];
	items.forEach((c) => {
		(c.lines || []).forEach((seg, idx) => {
			const stars = (seg || []).filter((s) => Number.isFinite(Number(s.ra)) && Number.isFinite(Number(s.decl)));
			if (stars.length < 2) return;
			const pts = stars.map((s) => projectedEquatorialItem({ ra: s.ra, decl: s.decl, epoch: "J2000" }, jd, obs, refr));
			host.createLine(`constellation-${c.abbr || "x"}-${idx}`, pts, coolSkyBlue, 0.42, group, LINE_RADIUS + 18, true);
		});
	});
	return group;
}

export function createConstellationBoundsImpl(host: RendererHost, observer: ObserverDataInfo): BabylonTransformNode {
	const B = requireBabylon();
	const group = host.makeGroup("constellation-bound-layer");
	const obs = observerFromData(observer);
	const jd = obs.jd || 2451545;
	const refr = host.refractionActive();
	const items: ConstellationRecord[] = ((CONSTELLATION_BOUNDS as { constellations?: ConstellationRecord[] })?.constellations) || [];
	items.forEach((c) => {
		(c.lines || []).forEach((seg, idx) => {
			const stars = (seg || []).filter((s) => Number.isFinite(Number(s.ra)) && Number.isFinite(Number(s.decl)));
			if (stars.length < 2) return;
			const pts = stars.map((s) => projectedEquatorialItem({ ra: s.ra, decl: s.decl, epoch: "J2000" }, jd, obs, refr));
			host.createLine(`constellation-bound-${c.abbr || "x"}-${idx}`, pts, new B.Color3(0.45, 0.5, 0.6), 0.22, group, LINE_RADIUS + 16, true);
		});
	});
	return group;
}

export function createStarNamesImpl(
	host: RendererHost,
	stars: CelestialItem[],
	observer: ObserverDataInfo,
): BabylonTransformNode {
	const B = requireBabylon();
	const group = host.makeGroup("starname-layer");
	const obs = observerFromData(observer);
	const jd = obs.jd || 2451545;
	const refr = host.refractionActive();
	(stars || []).forEach((star) => {
		if (!star || !Number.isFinite(Number(star.ra)) || !Number.isFinite(Number(star.decl))) return;
		if (Number(star.mag) > 2.6) return;
		const name = starProperName(star);
		if (!name) return;
		const proj = projectedEquatorialItem({ ra: star.ra, decl: star.decl, epoch: "J2000" }, jd, obs, refr);
		const plane = host.createTextPlane(name, 26, "#cfe0ff", "rgba(0,0,0,0)");
		plane.position = toSkyVector(proj, STAR_RADIUS + 8);
		plane.parent = group;
		plane.billboardMode = B.Mesh.BILLBOARDMODE_ALL;
		plane.metadata = { labelKind: "starName" };
		host.registerProjectableMesh(plane, { ra: star.ra, decl: star.decl, epoch: "J2000" }, STAR_RADIUS + 8);
	});
	return group;
}

export function createPrecessionCircleImpl(host: RendererHost, observer: ObserverDataInfo): BabylonTransformNode {
	const B = requireBabylon();
	const group = host.makeGroup("precession-layer");
	const obs = observerFromData(observer);
	const jd = obs.jd || 2451545;
	const refr = host.refractionActive();
	const beta = 90 - meanObliquityDeg(jd);
	const pts: SkyCoordPoint[] = [];
	for (let l = 0; l <= 360 + 1e-9; l += 4) {
		const e = eclipticToEquatorial(l % 360, beta, jd);
		if (e) pts.push(projectedEquatorialItem({ ra: e.ra, decl: e.decl }, jd, obs, refr));
	}
	host.createLine("precession-circle", pts, new B.Color3(0.66, 0.6, 0.86), 0.5, group, LINE_RADIUS + 12, true);
	const ncp = projectedEquatorialItem({ ra: 0, decl: 90 }, jd, obs, refr);
	const marker = B.MeshBuilder.CreateSphere("precession-ncp-mark", { diameter: 10, segments: 16 }, host.scene!);
	marker.position = toSkyVector(ncp, LINE_RADIUS + 12);
	marker.material = host.material("precession-ncp-mark-mat", new B.Color3(0.82, 0.76, 0.96), 0.9);
	marker.parent = group;
	marker.isPickable = false;
	marker.renderingGroupId = 2;
	marker.metadata = { groundAnchor: marker };
	host.registerProjectableMesh(marker, { ra: 0, decl: 90 }, LINE_RADIUS + 12);
	return group;
}

export function createAnalemmaImpl(host: RendererHost, observer: ObserverDataInfo, jdOverride?: number): BabylonTransformNode {
	const B = requireBabylon();
	const group = host.makeGroup("analemma-layer");
	const obs = observerFromData(observer);
	const jd0 = typeof jdOverride === "number" && Number.isFinite(jdOverride) ? jdOverride : obs.jd || 2451545;
	const refr = host.refractionActive();
	const pts: SkyCoordPoint[] = [];
	for (let k = 0; k < 24; k += 1) {
		const jdk = jd0 + Math.round((k * 365.2422) / 24);
		const lon = sunEclipticLongitude(jdk);
		const e = eclipticToEquatorial(lon, 0, jdk);
		if (!e) continue;
		const pos = equatorialToHorizontal(e.ra, e.decl, jdk, obs, refr);
		if (pos) pts.push({ altitudeAppa: pos.altitudeAppa, azimuth: pos.azimuth });
	}
	if (pts.length > 1) pts.push(pts[0]);
	host.createLine("analemma", pts, new B.Color3(1.0, 0.82, 0.4), 0.7, group, LINE_RADIUS + 4, false);
	return group;
}

export function rebuildAnalemmaImpl(host: RendererHost, jd: number, observer?: ObserverDataInfo): void {
	if (!host.groups) return;
	host.groups = host.groups.filter((g) => {
		if (g.name && g.name.indexOf("analemma-layer") === 0) {
			g.dispose(false, true);
			return false;
		}
		return true;
	});
	host.createAnalemma(observer || host.lastData?.observer || {}, jd);
	host.applyLayerVisibility();
}
