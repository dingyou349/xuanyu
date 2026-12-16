// Scene data loading, dynamic group cleanup, playback calibration blending,
// real-time celestial projection loop, and follower mesh synchronization.

import type { DateTime } from "../dateTime";
import {
	applyPrecessionMatrixInto,
	eclipticToEquatorial,
	equatorialToHorizontal,
	isJ2000Item,
	precessionMatrixJ2000ToDate,
	projectedEquatorialItem,
} from "../planetariumProjection";
import {
	DEFAULT_LAYERS,
	LAT_EXTRAP_MAX_DAYS,
	STAR_RADIUS,
} from "../planetariumConstants";
import {
	calibBlendFactor,
	normalizeDegrees,
	nowMs,
	observerFromFields,
	shortestArcDeg,
} from "../planetariumMath";
import {
	bodyName,
	houseForLon,
	shouldShowModeBoundItem,
	zodiacInfoForLon,
} from "../planetariumFormatters";
import { requireBabylon, type BabylonMesh, type BabylonTransformNode } from "../babylonTypes";
import type {
	CelestialItem,
	PlanetariumFields,
	PlanetariumLayersMap,
	PlanetariumSceneData,
	SkyCoordPoint,
} from "../planetariumTypes";
import { toSkyVector, toSkyVectorInto, type RendererHost } from "./rendererContext";

export function clearDataImpl(host: RendererHost): void {
	host.pickMeshes = [];
	host.bodyMeshes = {};
	host.projectableMeshes = [];
	host.projectableLines = [];
	host.followMeshes = [];
	host.groups.forEach((group) => group.dispose(false, true));
	host.groups = [];
	host.starPcs = null;
	host.starMesh = null;
	host.starCount = 0;
	host.starCatalog = [];
}

export function clearDynamicDataImpl(host: RendererHost, preserveStars = false): void {
	host._off = {};
	host._asterismsBuilt = false;
	if (preserveStars) {
		const isBrightStarMesh = (mesh: BabylonMesh | null | undefined): boolean =>
			Boolean(mesh && mesh.name && mesh.name.indexOf("bright-star-") === 0);
		const retainedBodyMeshes: Record<string, BabylonMesh> = {};
		Object.keys(host.bodyMeshes || {}).forEach((key) => {
			const mesh = host.bodyMeshes[key];
			if (isBrightStarMesh(mesh)) {
				retainedBodyMeshes[key] = mesh;
			}
		});
		host.pickMeshes = (host.pickMeshes || []).filter(isBrightStarMesh);
		host.bodyMeshes = retainedBodyMeshes;
		host.projectableMeshes = (host.projectableMeshes || []).filter((item) => isBrightStarMesh(item?.mesh));
		host.projectableLines = [];
		host.followMeshes = [];
		const keep: BabylonTransformNode[] = [];
		host.groups.forEach((group) => {
			if (group.name.indexOf("stars-layer") === 0 || group.name.indexOf("bright-stars-layer") === 0) {
				keep.push(group);
			} else {
				group.dispose(false, true);
			}
		});
		host.groups = keep;
		return;
	}
	host.pickMeshes = [];
	host.bodyMeshes = {};
	host.projectableMeshes = [];
	host.projectableLines = [];
	host.followMeshes = [];
	const keep: BabylonTransformNode[] = [];
	host.groups.forEach((group) => {
		if (group.name.indexOf("stars-layer") === 0) {
			keep.push(group);
		} else {
			group.dispose(false, true);
		}
	});
	host.groups = keep;
}

export function updateFollowersImpl(host: RendererHost): void {
	const B = requireBabylon();
	host.followMeshes.forEach((item) => {
		const target = host.bodyMeshes[item.targetId];
		if (!target || !target.position || !item.mesh) return;
		const offset = typeof item.offsetFactory === "function" ? item.offsetFactory(target) : B.Vector3.Zero();
		item.mesh.position = target.position.add(offset || B.Vector3.Zero());
	});
}

export function updateDataImpl(
	host: RendererHost,
	data: PlanetariumSceneData | null | undefined,
	layers?: Partial<PlanetariumLayersMap>,
): number | undefined {
	host.layers = { ...DEFAULT_LAYERS, ...(layers || {}) };
	if (!data) return undefined;
	const B = requireBabylon();
	host.lastData = data;
	host.currentMoonPhase = data.sky?.moonPhase ?? null;
	host._calibJd = null;
	const started = nowMs();
	const hasStarCatalog = Boolean(data.stars?.catalog?.length);
	host.updateSky(data);
	host.clearDynamicData(!hasStarCatalog && Boolean(host.starPcs));
	host.createCardinals();
	host.updateStars(data.stars?.catalog || []);
	host.createOverlayLines(data.overlays || {}, data.observer || {});
	const observerArg = data.observer || {};
	host.createPoles(observerArg);
	host._buildOffLayers(true);
	host.createBodies(data.bodies || []);
	host.createSu28Sectors(data.traditions?.su28 || [], observerArg);
	host.createTraditionalLayer("su28", data.traditions?.su28 || [], new B.Color3(0.9, 0.68, 0.36), 4.8);
	host.createTraditionalLayer("beidou", data.traditions?.beidou || [], new B.Color3(0.52, 0.82, 1), 6.2);
	if (host.layers && host.layers.xingguan) {
		host.ensureChineseAsterismsBuilt();
	}
	host.createPlanetTrails(data);
	host.applyLayerVisibility();
	return Math.round(nowMs() - started);
}

export function applyPlaybackCalibrationImpl(
	host: RendererHost,
	data: PlanetariumSceneData | null | undefined,
	time: DateTime | null | undefined,
	fields?: PlanetariumFields | null,
	skipReproject?: boolean,
	displayTime?: DateTime | null,
): number {
	if (!data) return 0;
	const started = nowMs();
	host.lastData = {
		...(host.lastData || {}),
		...data,
		stars: host.lastData?.stars ? host.lastData.stars : data.stars,
		overlays: host.lastData?.overlays ? host.lastData.overlays : data.overlays,
		traditions: host.lastData?.traditions ? host.lastData.traditions : data.traditions,
	};
	host.currentMoonPhase = data.sky?.moonPhase ? data.sky.moonPhase : host.currentMoonPhase;
	host.updateSky(data);
	const bodiesById: Record<string, CelestialItem> = {};
	(data.bodies || []).forEach((body) => {
		if (body && body.id) bodiesById[body.id] = body;
	});
	const newCalibJd = (time && (time.jdn || (typeof time.calcJdn === "function" ? time.calcJdn() : null))) || null;
	const oldCalibJd = host._calibJd;
	host.projectableMeshes.forEach((item) => {
		const body = item.source?.id ? bodiesById[item.source.id] : null;
		if (!body) return;
		const oldSrc = item.source;
		let prevExtrapLon: number | null = null;
		let prevExtrapLat: number | null = null;
		const calibDtJd =
			oldCalibJd !== null && newCalibJd !== null && Number.isFinite(oldCalibJd) && Number.isFinite(newCalibJd)
				? newCalibJd - oldCalibJd
				: null;
		const nowB = nowMs();
		const oldK = calibBlendFactor(oldSrc, nowB);
		if (calibDtJd !== null && Number.isFinite(oldSrc._baseLon) && Number.isFinite(oldSrc.lonspeed)) {
			prevExtrapLon = normalizeDegrees(
				(oldSrc._baseLon as number) + (oldSrc.lonspeed as number) * calibDtJd + (Number(oldSrc._blendLon) || 0) * oldK,
			);
		}
		if (calibDtJd !== null && Number.isFinite(oldSrc._baseLat)) {
			const latDt = Math.max(-LAT_EXTRAP_MAX_DAYS, Math.min(LAT_EXTRAP_MAX_DAYS, calibDtJd));
			prevExtrapLat =
				(oldSrc._baseLat as number) +
				(Number.isFinite(oldSrc.latspeed) ? (oldSrc.latspeed as number) * latDt : 0) +
				(Number(oldSrc._blendLat) || 0) * oldK;
		}
		item.source = body;
		body._baseLon = Number(body.lon);
		body._baseLat = Number.isFinite(Number(body.lat)) ? Number(body.lat) : 0;
		body._blendLon =
			skipReproject && prevExtrapLon !== null && Number.isFinite(Number(body.lon))
				? shortestArcDeg(prevExtrapLon - Number(body.lon))
				: 0;
		body._blendLat = skipReproject && prevExtrapLat !== null ? prevExtrapLat - body._baseLat : 0;
		if (Math.abs(body._blendLon) > 5 || Math.abs(body._blendLat) > 5) {
			body._blendLon = 0;
			body._blendLat = 0;
		}
		body._blendAt = body._blendLon !== 0 || body._blendLat !== 0 ? nowB : undefined;
		if (!skipReproject) {
			item.mesh.position = toSkyVector(body, item.radius);
		}
		if (item.mesh.metadata?.body) {
			item.mesh.metadata.body = { ...item.mesh.metadata.body, ...body, displayName: bodyName(body), layer: "body" };
		}
	});
	host.updateFollowers();
	host._calibJd = newCalibJd || host._calibJd || null;
	if (!skipReproject && (displayTime || time)) {
		host.updateProjectedTime((displayTime || time)!, fields);
	}
	if (host.layers && host.layers.analemma) {
		const ajd = (time && (time.jdn || (typeof time.calcJdn === "function" ? time.calcJdn() : 0))) || 0;
		if (Math.abs(ajd - (host._analemmaJd || -1e9)) > 1 / 48) {
			host._analemmaJd = ajd;
			host.rebuildAnalemma(ajd, observerFromFields(fields, host.lastData));
		}
	}
	return Math.round(nowMs() - started);
}

export function updateProjectedTimeImpl(
	host: RendererHost,
	time: DateTime | null | undefined,
	fields?: PlanetariumFields | null,
	applyRefractionOverride?: boolean,
): number {
	if (!time || !host.lastData) return 0;
	const B = requireBabylon();
	host._lastProjectedTime = time;
	host._lastProjectedFields = fields;
	const started = nowMs();
	const jd = time.jdn || time.calcJdn();
	const observer = observerFromFields(fields, host.lastData);
	host.setReadoutContext(jd, observer);
	const applyRefraction = typeof applyRefractionOverride === "boolean" ? applyRefractionOverride : host.refractionActive();

	if (!host._precessionMatrix || !Number.isFinite(host._precessionMatrixJd) || Math.abs(jd - host._precessionMatrixJd) > 0.5) {
		host._precessionMatrix = precessionMatrixJ2000ToDate(jd);
		host._precessionMatrixJd = jd;
	}
	const precessionMatrix = host._precessionMatrix;
	const eqScratch = host._eqScratch || (host._eqScratch = { ra: 0, decl: 0 });
	if (host.starPcs?.particles && host.starCatalog && host.starCatalog.length === host.starPcs.particles.length) {
		host.starCatalog.forEach((star, idx) => {
			const particle = host.starPcs!.particles[idx];
			if (!particle) return;
			applyPrecessionMatrixInto(precessionMatrix, Number(star.ra), Number(star.decl), eqScratch);
			const pos = equatorialToHorizontal(eqScratch.ra, eqScratch.decl, jd, observer, applyRefraction);
			if (pos) toSkyVectorInto(pos, STAR_RADIUS, particle.position);
		});
		host.starPcs.setParticles();
	}

	let sunAltAppa: number | null = null;
	if (host._calibJd === undefined || host._calibJd === null) {
		host._calibJd = jd;
	}
	const dtJd = jd - host._calibJd;
	const frameNow = nowMs();

	host.projectableMeshes.forEach((item) => {
		const isSun = Boolean(item?.source && item.source.id === "Sun");
		if (!isSun && item?.mesh && !host.layerAllowsMesh(item.mesh)) {
			if (item.mesh.isEnabled()) item.mesh.setEnabled(false);
			return;
		}
		let projected: CelestialItem | null = null;
		const src = item.source;
		if (src && Number.isFinite(src.lonspeed) && Number.isFinite(Number(src.lon))) {
			if (!Number.isFinite(src._baseLon)) {
				src._baseLon = Number(src.lon);
				src._baseLat = Number.isFinite(Number(src.lat)) ? Number(src.lat) : 0;
			}
			const kBlend = calibBlendFactor(src, frameNow);
			const extrapLon = normalizeDegrees((src._baseLon as number) + (src.lonspeed as number) * dtJd + (Number(src._blendLon) || 0) * kBlend);
			const latDt = Math.max(-LAT_EXTRAP_MAX_DAYS, Math.min(LAT_EXTRAP_MAX_DAYS, dtJd));
			const extrapLatRaw =
				(Number.isFinite(src.latspeed) ? (src._baseLat as number) + (src.latspeed as number) * latDt : (src._baseLat as number)) +
				(Number(src._blendLat) || 0) * kBlend;
			const extrapLat = Math.max(-90, Math.min(90, extrapLatRaw));
			const eq = eclipticToEquatorial(extrapLon, extrapLat, jd);
			if (eq) {
				const pos = equatorialToHorizontal(eq.ra, eq.decl, jd, observer, applyRefraction);
				if (pos) {
					projected = {
						...src,
						lon: extrapLon,
						lat: extrapLat,
						ra: eq.ra,
						decl: eq.decl,
						altitudeAppa: pos.altitudeAppa,
						altitudeTrue: pos.altitudeTrue,
						azimuth: pos.azimuth,
						visible: pos.altitudeAppa > 0,
						horizonState: pos.altitudeAppa > 0 ? "可见" : "地平线下",
					};
					src.lon = extrapLon;
					src.lat = extrapLat;
					src.ra = eq.ra;
					src.decl = eq.decl;
					src.altitudeAppa = pos.altitudeAppa;
					src.altitudeTrue = pos.altitudeTrue;
					src.azimuth = pos.azimuth;
					src.visible = projected.visible;
					src.horizonState = projected.horizonState;
					const zi = zodiacInfoForLon(extrapLon);
					src.zodiacSign = zi.zodiacSign;
					src.zodiacSignId = zi.zodiacSignId;
					src.zodiacDegree = zi.zodiacDegree;
					src.sign = zi.sign;
					src.signlon = zi.signlon;
					if (host.lastData?.overlays?.houses) {
						const h = houseForLon(extrapLon, host.lastData.overlays.houses);
						if (h !== null) src.house = h;
					}
				}
			}
		}
		if (!projected) {
			projected = projectedEquatorialItem(src, jd, observer, applyRefraction);
		}
		if (!projected || !item.mesh) return;
		if (isSun && projected.altitudeAppa !== undefined && projected.altitudeAppa !== null) {
			sunAltAppa = Number(projected.altitudeAppa);
		}
		item.lastProjectedSource = projected;
		item.mesh.position = toSkyVector(projected, item.radius);
		if (item.visibilityMode === "allAbove" && item.visibilitySources?.length) {
			const projectedVisibility = item.visibilitySources.map((source) => projectedEquatorialItem(source, jd, observer, applyRefraction));
			item.lastProjectedSources = projectedVisibility;
			item.mesh.setEnabled(host.layerAllowsMesh(item.mesh) && shouldShowModeBoundItem(item, host.viewMode, host.showBelowHorizon()));
		} else if (item.visibilityMode === "sourceAbove") {
			item.mesh.setEnabled(host.layerAllowsMesh(item.mesh) && shouldShowModeBoundItem(item, host.viewMode, host.showBelowHorizon()));
		}
		if (item.mesh.metadata?.body) {
			item.mesh.metadata.body = {
				...item.mesh.metadata.body,
				altitudeAppa: projected.altitudeAppa,
				azimuth: projected.azimuth,
				visible: projected.visible,
				horizonState: projected.horizonState,
			};
		}
	});

	if (sunAltAppa != null && host.viewMode !== "orbit") {
		const skyMode = host.skyModeFromSunAlt(sunAltAppa);
		if (skyMode && skyMode !== host._lastSyncedSkyMode) {
			if (!host.lastData) host.lastData = {};
			if (!host.lastData.sky) host.lastData.sky = {};
			host.lastData.sky.mode = skyMode;
			host.updateSky(host.lastData);
		}
	}
	host.updateMilkyWayOrientation(jd, observer, applyRefraction);
	host.updateMilkyWayGlowState();

	host.projectableLines.forEach((item) => {
		if (!item || !item.mesh || !item.sources || !item.sources.length) return;
		if (!host.layerAllowsMesh(item.mesh)) {
			if (item.mesh.isEnabled()) item.mesh.setEnabled(false);
			return;
		}
		let vectors;
		if (item.innerRadius !== undefined && item.sources.length === 1) {
			const projected = projectedEquatorialItem(item.sources[0], jd, observer, applyRefraction);
			vectors = [toSkyVector(projected, item.radius), toSkyVector(projected, item.innerRadius)];
		} else {
			const projectedSources: SkyCoordPoint[] = item.sources.map((source) =>
				projectedEquatorialItem(source, jd, observer, applyRefraction),
			);
			if (item.visibilityMode === "allAbove") {
				item.lastProjectedSources = projectedSources;
				item.mesh.setEnabled(host.layerAllowsMesh(item.mesh) && shouldShowModeBoundItem(item, host.viewMode, host.showBelowHorizon()));
			}
			vectors = projectedSources.map((projected) => toSkyVector(projected, item.radius));
		}
		B.MeshBuilder.CreateLines(item.mesh.name, { points: vectors, instance: item.mesh });
	});

	host.updateFollowers();
	if (host._followStar && host._followerMesh) {
		let fra = Number(host._followStar.ra);
		let fdecl = Number(host._followStar.decl);
		if (isJ2000Item(host._followStar)) {
			const baseRa = Number.isFinite(Number(host._followStar.raJ2000)) ? Number(host._followStar.raJ2000) : fra;
			const baseDecl = Number.isFinite(Number(host._followStar.declJ2000)) ? Number(host._followStar.declJ2000) : fdecl;
			applyPrecessionMatrixInto(precessionMatrix, baseRa, baseDecl, eqScratch);
			fra = eqScratch.ra;
			fdecl = eqScratch.decl;
		}
		const fpos = equatorialToHorizontal(fra, fdecl, jd, observer, applyRefraction);
		if (fpos) toSkyVectorInto(fpos, STAR_RADIUS, host._followerMesh.position);
	}
	host.updateSelectionReticlePosition();
	host._emitTelemetryIfNeeded(false);
	return Math.round(nowMs() - started);
}
