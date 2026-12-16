// Twenty-Eight Mansions (Su28) sectors & equatorial grid, traditional layers (Su28/Beidou),
// and lazy-built off-by-default layers.

import {
	eclipticToEquatorial,
	equatorialToHorizontal,
	projectedEquatorialItem,
} from "../planetariumProjection";
import { BODY_RADIUS } from "../planetariumConstants";
import { clamp, normalizeDegrees, observerFromData, su28SequenceIndex } from "../planetariumMath";
import {
	allAboveHorizon,
	circularMidpoint,
	northBasedAzimuth,
	su28DisplayName,
} from "../planetariumFormatters";
import {
	requireBabylon,
	type BabylonColor3,
	type BabylonTransformNode,
} from "../babylonTypes";
import type {
	CelestialItem,
	ObserverDataInfo,
	PlanetariumLayerKey,
	SkyCoordPoint,
} from "../planetariumTypes";
import { su28PalaceColor, toSkyVector, type RendererHost } from "./rendererContext";

export function createSu28SectorsImpl(host: RendererHost, items: CelestialItem[], observer: ObserverDataInfo): void {
	const B = requireBabylon();
	const normalizedObserver = observerFromData(observer);
	const sectorStars = (items || [])
		.filter((item) => item && item.type === "Fixed Star" && Number.isFinite(Number(item.ra)))
		.slice()
		.sort((a, b) => Number(a.ra) - Number(b.ra));
	if (sectorStars.length < 2) return;

	const group = host.makeGroup("su28-sector-layer");
	const sectorRadius = BODY_RADIUS - 22;
	const labelRadius = BODY_RADIUS - 2;
	sectorStars.forEach((item, idx) => {
		const next = sectorStars[(idx + 1) % sectorStars.length];
		const startRa = normalizeDegrees(Number(item.ra));
		const endRa = normalizeDegrees(Number(next.ra));
		const midRa = circularMidpoint(startRa, endRa);
		const midDecl = clamp((Number(item.decl) + Number(next.decl)) / 2, -72, 78);
		const sectorLabel = su28DisplayName(item);
		const color = su28PalaceColor(idx);
		const segmentVisible = host.showBelowHorizon() || allAboveHorizon([item, next]);
		const segment = host.createLine(
			`su28-sector-${item.id || item.name || idx}`,
			[item, next],
			color,
			0.7,
			group,
			sectorRadius,
			true,
		);
		if (segment) {
			segment.metadata = { layerKind: "su28Sector", label: `${sectorLabel}区间` };
			segment.setEnabled(segmentVisible);
			const registered = host.projectableLines.find((lineItem) => lineItem.mesh === segment);
			if (registered) {
				registered.visibilityMode = "allAbove";
				registered.lastProjectedSources = [item, next];
			}
		}
		const labelSource: CelestialItem = {
			ra: midRa,
			decl: midDecl,
			name: `${sectorLabel}区间`,
			altitudeAppa: 0,
			azimuth: 0,
		};
		const label = host.createTextPlane(`${sectorLabel}区间`, 26, "#dceeff", "rgba(0,0,0,0)");
		label.position = toSkyVector(
			projectedEquatorialItem(labelSource, normalizedObserver.jd || 2451545, normalizedObserver),
			labelRadius,
		);
		label.parent = group;
		label.billboardMode = B.Mesh.BILLBOARDMODE_ALL;
		label.metadata = { labelKind: "su28Sector" };
		label.setEnabled(segmentVisible);
		host.registerProjectableMesh(label, labelSource, labelRadius, {
			visibilityMode: "allAbove",
			visibilitySources: [item, next],
			lastProjectedSources: [item, next],
		});
	});
}

export function createSu28GridImpl(
	host: RendererHost,
	items: CelestialItem[],
	observer: ObserverDataInfo,
): BabylonTransformNode | null {
	const B = requireBabylon();
	const sectorStars = (items || [])
		.filter((item) => item && item.type === "Fixed Star" && Number.isFinite(Number(item.ra)))
		.slice()
		.sort((a, b) => Number(a.ra) - Number(b.ra));
	if (sectorStars.length < 2) return null;

	const group = host.makeGroup("grid-su28-layer");
	const obs = observerFromData(observer);
	const jd = obs.jd || 2451545;
	const refr = host.refractionActive();
	const radius = 756;
	const density = 96;
	const declLo = -90;
	const declHi = 90;
	const dvs = (declHi - declLo) / density;

	sectorStars.forEach((item, idx) => {
		const ra = normalizeDegrees(Number(item.ra));
		const seq = su28SequenceIndex(item);
		const ord = seq >= 0 ? seq : idx;
		const color = su28PalaceColor(ord);
		const isPalaceHead = ord % 7 === 0;
		const pts: SkyCoordPoint[] = [];
		for (let d = declLo; d <= declHi + 1e-9; d += dvs) {
			const horiz = equatorialToHorizontal(ra, d, jd, obs, refr);
			pts.push({ ...(horiz || {}), ra, decl: d });
		}
		const line = host.createLine(
			`grid-su28-mer-${item.id || item.name || idx}`,
			pts,
			color,
			isPalaceHead ? 0.42 : 0.3,
			group,
			radius,
			true,
		);
		if (line) line.metadata = { gridKey: "su28Grid" };
	});

	const equatorColor = new B.Color3(0.86, 0.74, 0.46);
	const us = 360 / density;
	const eqPts: SkyCoordPoint[] = [];
	for (let u = 0; u <= 360 + 1e-9; u += us) {
		const ra = u % 360;
		const horiz = equatorialToHorizontal(ra, 0, jd, obs, refr);
		eqPts.push({ ...(horiz || {}), ra, decl: 0 });
	}
	const eqLine = host.createLine("grid-su28-par-0", eqPts, equatorColor, 0.3, group, radius, true);
	if (eqLine) eqLine.metadata = { gridKey: "su28Grid" };

	const labelRadius = radius + 6;
	const gate = Boolean(host.layers.su28Grid);
	sectorStars.forEach((item, idx) => {
		const next = sectorStars[(idx + 1) % sectorStars.length];
		const startRa = normalizeDegrees(Number(item.ra));
		const endRa = normalizeDegrees(Number(next.ra));
		const midRa = circularMidpoint(startRa, endRa);
		const color = su28PalaceColor(idx);
		const labelColor = `#${color.toHexString().slice(1)}`;
		const sectorLabel = su28DisplayName(item);
		const labelSource: CelestialItem = { ra: midRa, decl: 0, name: sectorLabel, altitudeAppa: 0, azimuth: 0 };
		const plane = host.createTextPlane(sectorLabel, 24, labelColor, "rgba(0,0,0,0)");
		plane.position = toSkyVector(projectedEquatorialItem(labelSource, jd, obs, refr), labelRadius);
		plane.parent = group;
		plane.billboardMode = B.Mesh.BILLBOARDMODE_ALL;
		plane.metadata = { gridKey: "su28Grid", labelKind: "su28GridName" };
		plane.setEnabled(gate);
		host.registerProjectableMesh(plane, labelSource, labelRadius);
	});
	return group;
}

export function createTraditionalLayerImpl(
	host: RendererHost,
	kind: string,
	items: CelestialItem[],
	color: BabylonColor3,
	diameter?: number,
): void {
	const B = requireBabylon();
	const group = host.makeGroup(`${kind}-layer`);
	items.forEach((raw) => {
		const ts =
			kind === "su28" && raw?.trueStar && Number.isFinite(Number(raw.trueStar.ra))
				? raw.trueStar
				: null;
		const item: CelestialItem = ts
			? {
					...raw,
					ra: ts.ra,
					decl: ts.decl,
					azimuth: ts.azimuth,
					altitudeTrue: ts.altitudeTrue,
					altitudeAppa: ts.altitudeAppa,
					distanceStar: ts.name,
				}
			: raw;
		const mesh = B.MeshBuilder.CreateSphere(
			`${kind}-${item.id || item.name}`,
			{ diameter: diameter || 5, segments: 8 },
			host.scene!,
		);
		mesh.position = toSkyVector(item, BODY_RADIUS - 28);
		mesh.material = host.material(`${kind}-mat-${item.id || item.name}`, color, 0.9);
		mesh.parent = group;
		mesh.metadata = { body: { ...item, displayName: item.name || item.id, layer: kind } };
		host.pickMeshes.push(mesh);
		host.registerProjectableMesh(mesh, item, BODY_RADIUS - 28);
		if (item.id) host.bodyMeshes[item.id] = mesh;
		if (item.name) host.bodyMeshes[item.name] = mesh;
	});
	if (kind === "beidou" && items.length > 1) {
		host.createLine("beidou-line", items, color, 0.72, group, BODY_RADIUS - 28, true);
	}
}

export function buildOffLayersImpl(host: RendererHost, skipApply: boolean): boolean {
	if (!host.lastData) return false;
	const B = requireBabylon();
	if (!host._off) host._off = {};
	const data = host.lastData;
	const observerArg = data.observer || {};
	const L = host.layers;
	let built = false;
	const need = (k: PlanetariumLayerKey): boolean => {
		if (L[k] && !host._off[k]) {
			host._off[k] = true;
			built = true;
			return true;
		}
		return false;
	};

	if (need("galacticEquator")) host.createGalacticEquator(observerArg);
	if (need("milkyWay")) host.createMilkyWay(observerArg);
	if (need("horizontalGrid")) {
		const g = host.createCoordinateGrid({
			groupName: "grid-horizontal-layer",
			layerKey: "horizontalGrid",
			observer: observerArg,
			color: new B.Color3(0.3, 0.78, 0.62),
			alpha: 0.34,
			radius: 752,
			projectable: false,
			meridianStep: 30,
			parallelStep: 15,
			vRange: [-90, 90],
			skipPrincipal: 0,
			polarFade: true,
			emphasizeColure: true,
			toAltAz: (az, alt) => ({ altitudeAppa: alt, azimuth: az }),
		});
		host.createGridLabels({ group: g, gridKey: "horizontalGrid", kind: "horizontal", observer: observerArg, color: "#c8ffe8", radius: 752 });
	}
	if (need("equatorialGrid")) {
		const g = host.createCoordinateGrid({
			groupName: "grid-equatorial-layer",
			layerKey: "equatorialGrid",
			observer: observerArg,
			color: new B.Color3(0.42, 0.54, 0.92),
			alpha: 0.32,
			radius: 754,
			projectable: true,
			meridianStep: 15,
			parallelStep: 15,
			vRange: [-90, 90],
			skipPrincipal: 0,
			polarFade: true,
			emphasizeColure: true,
			toAltAz: (ra, dec, jd, obs, refr) => ({ ...(equatorialToHorizontal(ra, dec, jd, obs, refr) || {}), ra, decl: dec }),
		});
		host.createGridLabels({
			group: g,
			gridKey: "equatorialGrid",
			kind: "equatorial",
			observer: observerArg,
			color: "#aac0ff",
			tickColor: new B.Color3(0.42, 0.54, 0.92),
			radius: 754,
		});
	}
	if (need("eclipticGrid")) {
		const g = host.createCoordinateGrid({
			groupName: "grid-ecliptic-layer",
			layerKey: "eclipticGrid",
			observer: observerArg,
			color: new B.Color3(1.0, 0.7, 0.22),
			alpha: 0.32,
			radius: 770,
			projectable: true,
			meridianStep: 30,
			parallelStep: 15,
			vRange: [-90, 90],
			skipPrincipal: 0,
			polarFade: true,
			emphasizeColure: true,
			toAltAz: (lon, lat, jd, obs, refr) => {
				const e = eclipticToEquatorial(lon, lat, jd);
				if (!e) return {};
				return { ...(equatorialToHorizontal(e.ra, e.decl, jd, obs, refr) || {}), ra: e.ra, decl: e.decl };
			},
		});
		host.createGridLabels({
			group: g,
			gridKey: "eclipticGrid",
			kind: "ecliptic",
			observer: observerArg,
			color: "#ffe6a8",
			tickColor: new B.Color3(1.0, 0.7, 0.22),
			radius: 770,
		});
	}
	if (need("su28Grid")) host.createSu28Grid(data.traditions?.su28 || [], observerArg);
	if (need("raHourScale")) {
		host.createCircleScale({
			groupName: "scale-equator-layer",
			observer: observerArg,
			projectable: true,
			baseRadius: 756,
			minorStep: 15,
			step: 30,
			tickColor: new B.Color3(0.42, 0.54, 0.92),
			labelColor: "#aac0ff",
			labelFor: (a) => `${Math.round(a / 15)}h`,
			toAnchor: (a, jd, obs, refr) => projectedEquatorialItem({ ra: a, decl: 0 }, jd, obs, refr),
		});
	}
	if (need("eclipticDegreeScale")) {
		host.createCircleScale({
			groupName: "scale-ecliptic-layer",
			observer: observerArg,
			projectable: true,
			baseRadius: 774,
			minorStep: 10,
			step: 30,
			tickColor: new B.Color3(1.0, 0.7, 0.22),
			labelColor: "#ffe6a8",
			labelFor: (a) => `${Math.round(a)}°`,
			toAnchor: (a, jd, obs, refr) => {
				const e = eclipticToEquatorial(a, 0, jd);
				return e ? projectedEquatorialItem({ ra: e.ra, decl: e.decl }, jd, obs, refr) : null;
			},
		});
	}
	if (need("azimuthScale")) {
		host.createCircleScale({
			groupName: "scale-horizon-layer",
			observer: observerArg,
			projectable: false,
			baseRadius: 760,
			minorStep: 15,
			step: 30,
			tickColor: new B.Color3(0.48, 0.82, 0.96),
			labelColor: "#c8ffe8",
			labelFor: (a) => `${northBasedAzimuth(a)}°`,
			toAnchor: (a) => ({ altitudeAppa: 0, azimuth: a }),
		});
	}
	if (need("altitudeScale")) {
		host.createCircleScale({
			groupName: "scale-meridian-layer",
			observer: observerArg,
			projectable: false,
			baseRadius: 758,
			range: [0, 90],
			minorStep: 10,
			step: 30,
			tickColor: new B.Color3(0.48, 0.68, 0.88),
			labelColor: "#c0d2f0",
			labelFor: (a) => `${Math.round(a)}°`,
			toAnchor: (a) => ({ altitudeAppa: a, azimuth: 180 }),
		});
	}
	if (need("threeEnclosures")) host.createEnclosures(observerArg);
	if (need("constellationLines")) host.createConstellationLines(observerArg);
	if (need("constellationBounds")) host.createConstellationBounds(observerArg);
	if (need("starNames")) host.createStarNames(data.stars?.catalog || [], observerArg);
	if (need("precessionCircle")) host.createPrecessionCircle(observerArg);
	if (need("analemma")) host.createAnalemma(observerArg);
	if (built && !skipApply) host.applyLayerVisibility();
	return built;
}
