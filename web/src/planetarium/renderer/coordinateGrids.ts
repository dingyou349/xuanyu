// Coordinate grids, principal circle scales, grid coordinate labels,
// overlay circles (horizon/meridian/equator/ecliptic/houses/zodiac), and celestial/ecliptic/galactic poles.

import { eclipticToEquatorial, projectedEquatorialItem } from "../planetariumProjection";
import { LINE_RADIUS } from "../planetariumConstants";
import { observerFromData } from "../planetariumMath";
import {
	circularMidpoint,
	houseDisplayName,
	northBasedAzimuth,
	preferredVisiblePoint,
} from "../planetariumFormatters";
import {
	requireBabylon,
	type BabylonMesh,
	type BabylonTransformNode,
} from "../babylonTypes";
import type {
	HouseOverlayItem,
	ObserverDataInfo,
	PlanetariumOverlays,
	SkyCoordPoint,
	ZodiacOverlayItem,
} from "../planetariumTypes";
import {
	toSkyVector,
	type CircleScaleConfig,
	type CoordinateGridConfig,
	type GridLabelsConfig,
	type PoleConfig,
	type RendererHost,
} from "./rendererContext";

export function createCoordinateGridImpl(host: RendererHost, cfg: CoordinateGridConfig): BabylonTransformNode {
	const group = host.makeGroup(cfg.groupName);
	const obs = observerFromData(cfg.observer);
	const jd = obs.jd || 2451545;
	const refr = host.refractionActive();
	const density = cfg.density || 96;
	const baseAlpha = cfg.alpha;
	const polarFade = (v: number): number => {
		if (!cfg.polarFade) return 1;
		const a = Math.abs(v);
		if (a <= 50) return 1;
		return Math.max(0.34, 1 - ((a - 50) / 50) * 0.6);
	};

	for (let u = 0; u < 360; u += cfg.meridianStep) {
		const pts: SkyCoordPoint[] = [];
		const vs = (cfg.vRange[1] - cfg.vRange[0]) / density;
		for (let v = cfg.vRange[0]; v <= cfg.vRange[1] + 1e-9; v += vs) {
			pts.push(cfg.toAltAz(u, v, jd, obs, refr));
		}
		const principal = u % 90 === 0;
		const isColure = Boolean(cfg.emphasizeColure) && u % 180 === 0;
		let mAlpha = principal ? baseAlpha : baseAlpha * 0.6;
		if (isColure) mAlpha = Math.min(1, mAlpha * 1.15);
		const line = host.createLine(
			`${cfg.groupName}-mer-${u}${isColure ? "-colure" : ""}`,
			pts,
			cfg.color,
			mAlpha,
			group,
			cfg.radius,
			cfg.projectable,
		);
		if (line) {
			line.metadata = { gridKey: cfg.layerKey, baseAlpha: mAlpha, lodFine: !principal && !isColure };
		}
	}

	for (let v = cfg.vRange[0] + cfg.parallelStep; v < cfg.vRange[1]; v += cfg.parallelStep) {
		if (cfg.skipPrincipal !== undefined && Math.abs(v - cfg.skipPrincipal) < 1e-6) continue;
		const pts: SkyCoordPoint[] = [];
		const us = 360 / density;
		for (let u = 0; u <= 360 + 1e-9; u += us) {
			pts.push(cfg.toAltAz(u % 360, v, jd, obs, refr));
		}
		const pAlpha = (v === 0 ? baseAlpha : baseAlpha * 0.55) * polarFade(v);
		const line = host.createLine(`${cfg.groupName}-par-${Math.round(v)}`, pts, cfg.color, pAlpha, group, cfg.radius, cfg.projectable);
		if (line) {
			const isFineParallel = v !== 0 && Math.abs(v % 30) > 1e-6;
			line.metadata = { gridKey: cfg.layerKey, baseAlpha: pAlpha, lodFine: isFineParallel };
		}
	}
	return group;
}

export function createCircleScaleImpl(host: RendererHost, cfg: CircleScaleConfig): BabylonTransformNode {
	const B = requireBabylon();
	const group = host.makeGroup(cfg.groupName);
	const obs = observerFromData(cfg.observer);
	const jd = obs.jd || 2451545;
	const refr = host.refractionActive();
	const r0 = cfg.baseRadius;
	const minorStep = cfg.minorStep || cfg.step;
	const lo = cfg.range ? cfg.range[0] : 0;
	const hi = cfg.range ? cfg.range[1] : 360 - minorStep;
	const minorLen = 5;
	const majorLen = 12;
	const tickColor = cfg.tickColor || new B.Color3(0.6, 0.7, 0.95);

	for (let a = lo; a <= hi + 1e-9; a += minorStep) {
		const isMajor = Math.abs(((a % cfg.step) + cfg.step) % cfg.step) < 1e-6;
		const anchor = cfg.toAnchor(a, jd, obs, refr);
		if (!anchor) continue;
		host.createShortRadialLine(
			`${cfg.groupName}-tick-${Math.round(a * 10)}`,
			anchor,
			tickColor,
			isMajor ? 0.95 : 0.55,
			group,
			r0 + (isMajor ? majorLen : minorLen),
			r0 - 1,
			cfg.projectable,
		);
	}

	const labelR = r0 + majorLen + 9;
	for (let a = lo; a <= hi + 1e-9; a += cfg.step) {
		const text = cfg.labelFor ? cfg.labelFor(a) : null;
		if (!text) continue;
		const anchor = cfg.toAnchor(a, jd, obs, refr);
		if (!anchor) continue;
		const proj = cfg.projectable ? projectedEquatorialItem(anchor, jd, obs, refr) : anchor;
		const plane = host.createTextPlane(text, cfg.fontPx || 32, cfg.labelColor || "#cdd9f2", "rgba(0,0,0,0)");
		plane.position = toSkyVector(proj, labelR);
		plane.parent = group;
		plane.billboardMode = B.Mesh.BILLBOARDMODE_ALL;
		plane.metadata = { labelKind: "scaleNum" };
		if (cfg.projectable && Number.isFinite(Number(proj.ra))) {
			host.registerProjectableMesh(plane, { ra: proj.ra, decl: proj.decl }, labelR);
		}
	}
	return group;
}

export function createGridLabelsImpl(host: RendererHost, cfg: GridLabelsConfig): void {
	const B = requireBabylon();
	const obs = observerFromData(cfg.observer);
	const jd = obs.jd || 2451545;
	const refr = host.refractionActive();
	const radius = cfg.radius;
	const isEq = cfg.kind === "equatorial";
	const isEc = cfg.kind === "ecliptic";
	const gateH = Boolean(host.layers[cfg.gridKey]) && Boolean(host.layers.coordLabels);

	if (cfg.kind === "horizontal") {
		const tickColorH = cfg.tickColor || new B.Color3(0.42, 0.78, 0.62);
		for (let az = 0; az < 360; az += 30) {
			const anchorAlt = 2;
			const tk = host.createShortRadialLine(
				`${cfg.gridKey}-aztick-${az}`,
				{ altitudeAppa: anchorAlt, azimuth: az },
				tickColorH,
				az % 90 === 0 ? 0.9 : 0.5,
				cfg.group,
				radius + (az % 90 === 0 ? 12 : 6),
				radius - 1,
				false,
			);
			if (tk) {
				tk.metadata = { labelKind: "gridCoord", gridKey: cfg.gridKey };
				tk.setEnabled(gateH);
			}
			const plane = host.createTextPlane(`${northBasedAzimuth(az)}°`, 30, cfg.color, "rgba(0,0,0,0)");
			plane.position = toSkyVector({ altitudeAppa: anchorAlt, azimuth: az }, radius + 22);
			plane.parent = cfg.group;
			plane.billboardMode = B.Mesh.BILLBOARDMODE_ALL;
			plane.metadata = { labelKind: "gridCoord", gridKey: cfg.gridKey };
			plane.setEnabled(gateH);
		}
		return;
	}
	if (!isEq && !isEc) return;

	const tickColor = cfg.tickColor || new B.Color3(0.6, 0.7, 0.95);
	const degTxt = (d: number) => `${d > 0 ? `+${d}` : `${d}`}°`;
	const toEq = (lat: number): { ra: number; decl: number } | null => {
		if (isEq) return { ra: 0, decl: lat };
		const e = eclipticToEquatorial(0, lat, jd);
		return e ? { ra: e.ra, decl: e.decl } : null;
	};
	const majors: Record<string, number> = { "30": 1, "60": 1, "-30": 1, "-60": 1 };
	const gate = Boolean(host.layers[cfg.gridKey]) && Boolean(host.layers.coordLabels);

	for (let lat = -80; lat <= 80 + 1e-9; lat += 10) {
		if (Math.abs(lat) < 1e-6) continue;
		const src = toEq(lat);
		if (!src) continue;
		const isMajor = Boolean(majors[`${lat}`]);
		const proj = projectedEquatorialItem(src, jd, obs, refr);
		const tk = host.createShortRadialLine(
			`${cfg.gridKey}-lattick-${lat}`,
			proj,
			tickColor,
			isMajor ? 0.9 : 0.5,
			cfg.group,
			radius + (isMajor ? 12 : 6),
			radius - 1,
			true,
		);
		if (tk) {
			tk.metadata = { labelKind: "gridCoord", gridKey: cfg.gridKey };
			tk.setEnabled(gate);
		}
		if (isMajor) {
			const plane = host.createTextPlane(degTxt(lat), 32, cfg.color, "rgba(0,0,0,0)");
			plane.position = toSkyVector(proj, radius + 21);
			plane.parent = cfg.group;
			plane.billboardMode = B.Mesh.BILLBOARDMODE_ALL;
			plane.metadata = { labelKind: "gridCoord", gridKey: cfg.gridKey };
			plane.setEnabled(gate);
			host.registerProjectableMesh(plane, src, radius + 21);
		}
	}
}

export function createOverlayLinesImpl(host: RendererHost, overlays: PlanetariumOverlays, observer: ObserverDataInfo): void {
	const B = requireBabylon();
	const normalizedObserver = observerFromData(observer);
	const group = host.makeGroup("overlay-layer");
	host.createLine("horizon", overlays.horizon?.points, new B.Color3(0.45, 0.78, 0.92), 0.48, group, LINE_RADIUS);
	host.createLine("meridian", overlays.meridian?.points, new B.Color3(0.46, 0.64, 0.86), 0.18, group, LINE_RADIUS - 2);
	host.createLine("equator", overlays.equator?.points, new B.Color3(0.46, 0.62, 0.94), 0.26, group, LINE_RADIUS - 4, true);
	host.createLine("ecliptic", overlays.ecliptic?.points, new B.Color3(0.95, 0.78, 0.42), 0.86, group, LINE_RADIUS + 14, true);
	(overlays.houses || []).forEach((item) => {
		host.createShortRadialLine(`house-${item.id}`, item, new B.Color3(0.48, 0.78, 0.65), 0.24, group, LINE_RADIUS + 20, LINE_RADIUS - 46, true);
	});
	host.createHouseLabels(overlays.houses || [], normalizedObserver, group);
	host.createZodiacSectors(overlays.zodiac || [], normalizedObserver);
}

export function createHouseLabelsImpl(
	host: RendererHost,
	houses: HouseOverlayItem[],
	observer: { lat: number; lon: number; jd?: number },
	parent: BabylonTransformNode,
): void {
	const B = requireBabylon();
	const list = (houses || []).filter((item) => item && Number.isFinite(Number(item.lon)));
	if (list.length < 2) return;
	const radius = LINE_RADIUS - 12;
	const jd = observer?.jd || 2451545;
	list.forEach((item, idx) => {
		const next = list[(idx + 1) % list.length];
		if (!next || !Number.isFinite(Number(next.lon))) return;
		const label = houseDisplayName(item, idx);
		const labelLon = circularMidpoint(item.lon, next.lon);
		const eq = eclipticToEquatorial(labelLon, 0, jd) || { ra: labelLon, decl: 0 };
		const source = { id: `house-label-${idx + 1}`, name: label, lon: labelLon, lat: 0, ra: eq.ra, decl: eq.decl };
		const projected = projectedEquatorialItem(source, jd, observer || { lat: 0, lon: 0 });
		const text = host.createTextPlane(label, 48, "#d7ffe4", "rgba(0,0,0,0)");
		text.name = `house-label-${idx + 1}`;
		text.position = toSkyVector(projected, radius);
		text.parent = parent;
		text.billboardMode = B.Mesh.BILLBOARDMODE_ALL;
		text.metadata = { labelKind: "houseSector" };
		text.setEnabled(host.viewMode === "orbit" || Number(projected?.altitudeAppa) > 0);
		host.registerProjectableMesh(text, source, radius, {
			visibilityMode: "sourceAbove",
			lastProjectedSource: projected,
		});
	});
}

export function createZodiacSectorsImpl(
	host: RendererHost,
	zodiacItems: ZodiacOverlayItem[],
	observer: { lat: number; lon: number; jd?: number },
): void {
	if (!zodiacItems || !zodiacItems.length) return;
	const B = requireBabylon();
	const group = host.makeGroup("zodiac-sector-layer");
	const labelRadius = LINE_RADIUS + 30;
	zodiacItems.forEach((item, idx) => {
		const points = item?.points || [];
		if (points.length < 2) return;
		const label = item.label || `星座${idx + 1}`;
		const anchor = preferredVisiblePoint(points) || points[Math.floor(points.length / 2)];
		const anchorLon = Number(anchor?.lon);
		const labelLon = Number.isFinite(anchorLon)
			? anchorLon
			: Number.isFinite(Number(item.startLon)) && Number.isFinite(Number(item.endLon))
				? circularMidpoint(item.startLon, item.endLon)
				: 0;
		const labelLat = 2.2;
		const jd = observer?.jd || 2451545;
		const eq = eclipticToEquatorial(labelLon, labelLat, jd) || { ra: labelLon, decl: 0 };
		const labelSource = { lon: labelLon, lat: labelLat, ra: eq.ra, decl: eq.decl, name: `${label}座` };
		const text = host.createTextPlane(`${label}座`, 52, "#ffe9a8", "rgba(0,0,0,0)");
		text.position = toSkyVector(projectedEquatorialItem(labelSource, jd, observer || { lat: 0, lon: 0 }), labelRadius);
		text.parent = group;
		text.billboardMode = B.Mesh.BILLBOARDMODE_ALL;
		text.metadata = { labelKind: "zodiacSector" };
		host.registerProjectableMesh(text, labelSource, labelRadius);
	});
}

export function createPoleImpl(host: RendererHost, cfg: PoleConfig): BabylonMesh {
	const B = requireBabylon();
	const obs = observerFromData(cfg.observer);
	const jd = obs.jd || 2451545;
	const group = cfg.group;
	const radius = cfg.radius || LINE_RADIUS + 86;
	let ra = cfg.ra;
	let decl = cfg.decl;
	if ((ra === undefined || decl === undefined) && cfg.lon !== undefined) {
		const eq = eclipticToEquatorial(cfg.lon, cfg.lat || 0, jd);
		if (eq) {
			ra = eq.ra;
			decl = eq.decl;
		}
	}
	const declVal = decl ?? 0;
	const source = { id: cfg.id, name: cfg.name, ra, decl: declVal };
	const projected = projectedEquatorialItem(source, jd, obs);
	const position = toSkyVector(projected, radius);
	const color = cfg.color || new B.Color3(0.7, 0.92, 1);
	const haloColor = cfg.haloColor || color;
	const labelColor = cfg.labelColor || "#dff7ff";

	const marker = B.MeshBuilder.CreateSphere(`${cfg.id}-marker`, { diameter: 18, segments: 24 }, host.scene!);
	marker.position.copyFrom(position);
	marker.material = host.material(`${cfg.id}-marker-mat`, color, 0.96);
	marker.parent = group;
	marker.isPickable = false;
	marker.renderingGroupId = 2;
	marker.metadata = { poleId: cfg.id, groundAnchor: marker };
	host.registerProjectableMesh(marker, source, radius);

	const halo = B.MeshBuilder.CreateSphere(`${cfg.id}-halo`, { diameter: 46, segments: 24 }, host.scene!);
	halo.position.copyFrom(position);
	const haloMat = host.material(`${cfg.id}-halo-mat`, haloColor, 0.22);
	haloMat.alphaMode = B.Engine.ALPHA_ADD;
	halo.material = haloMat;
	halo.parent = group;
	halo.isPickable = false;
	halo.renderingGroupId = 1;
	halo.metadata = { poleId: cfg.id, groundAnchor: marker };
	host.registerFollowerMesh(halo, `${cfg.id}-marker`, () => B.Vector3.Zero());
	host.bodyMeshes[`${cfg.id}-marker`] = marker;

	const drawCross = cfg.drawCross !== undefined ? cfg.drawCross : Math.abs(declVal) >= 89.5;
	if (drawCross) {
		const crossColor = cfg.crossColor || new B.Color3(0.8, 0.96, 1);
		const crossDecl = declVal - Math.sign(declVal) * 1.6;
		const mk = (ang: number) => projectedEquatorialItem({ ra: ang, decl: crossDecl }, jd, obs);
		const horizontal = host.createLine(`${cfg.id}-cross-horizontal`, [mk(350), mk(10)], crossColor, 0.72, group, radius + 2, true);
		if (horizontal) {
			horizontal.renderingGroupId = 2;
			horizontal.metadata = { poleId: cfg.id, groundAnchor: marker };
		}
		const vertical = host.createLine(`${cfg.id}-cross-vertical`, [mk(90), mk(270)], crossColor, 0.72, group, radius + 2, true);
		if (vertical) {
			vertical.renderingGroupId = 2;
			vertical.metadata = { poleId: cfg.id, groundAnchor: marker };
		}
	}

	const label = host.createTextPlane(cfg.name, 40, labelColor, "rgba(0,0,0,0)");
	label.position = position.add(new B.Vector3(0, 34, 0));
	label.parent = group;
	label.billboardMode = B.Mesh.BILLBOARDMODE_ALL;
	label.metadata = { labelKind: "pole", poleId: cfg.id, groundAnchor: marker };
	host.registerFollowerMesh(label, `${cfg.id}-marker`, () => new B.Vector3(0, 34, 0));
	return marker;
}

export function createPolesImpl(host: RendererHost, observer: ObserverDataInfo): BabylonTransformNode {
	const B = requireBabylon();
	const obs = observerFromData(observer);
	const jd = obs.jd || 2451545;
	const g = host.makeGroup("pole-layer");
	const blue = new B.Color3(0.7, 0.92, 1);
	const gold = new B.Color3(0.95, 0.78, 0.4);
	const magenta = new B.Color3(0.78, 0.55, 0.95);
	host.createPole({ id: "north-celestial-pole", name: "北天极", ra: 0, decl: 90, color: blue, group: g, observer });
	host.createPole({ id: "south-celestial-pole", name: "南天极", ra: 0, decl: -90, color: blue, group: g, observer });
	const nep = eclipticToEquatorial(0, 90, jd);
	const sep = eclipticToEquatorial(0, -90, jd);
	if (nep) host.createPole({ id: "north-ecliptic-pole", name: "北黄极", ra: nep.ra, decl: nep.decl, color: gold, labelColor: "#ffe6a8", group: g, observer });
	if (sep) host.createPole({ id: "south-ecliptic-pole", name: "南黄极", ra: sep.ra, decl: sep.decl, color: gold, labelColor: "#ffe6a8", group: g, observer });
	host.createPole({ id: "north-galactic-pole", name: "北银极", ra: 192.85948, decl: 27.12825, color: magenta, labelColor: "#f0d4ff", group: g, observer });
	host.createPole({ id: "south-galactic-pole", name: "南银极", ra: 12.85948, decl: -27.12825, color: magenta, labelColor: "#f0d4ff", group: g, observer });
	return g;
}
