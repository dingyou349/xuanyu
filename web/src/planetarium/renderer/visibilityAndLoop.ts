// Layer & label visibility, grid LOD fade, HUD telemetry snapshot projection,
// and on-demand / gated Babylon render loop lifecycle.

import {
	ALWAYS_LABELED_BODY_IDS,
	GROUND_MAX_FOV,
	PLANETARIUM_IDLE_FRAME_MS,
	PLANETARIUM_SETTLE_MS,
} from "../planetariumConstants";
import {
	clamp,
	equatorialToEcliptic,
	horizontalToEquatorial,
	nowMs,
	radToDeg,
	skyDirectionFromVector,
} from "../planetariumMath";
import { bodyName, northBasedAzimuth, shouldShowModeBoundItem } from "../planetariumFormatters";
import { requireBabylon, type BabylonMesh, type BabylonTransformNode } from "../babylonTypes";
import type { PlanetariumTelemetry, ProjectedBodyTelemetry } from "../planetariumTypes";
import {
	SKY_REGION_LABEL_KINDS,
	bodyBelowHorizon,
	type RendererHost,
} from "./rendererContext";

export function applyLabelVisibilityImpl(host: RendererHost): void {
	if (!host.camera || !host.scene) return;
	const ground = host.viewMode === "ground";
	const showBody = host._htmlLabelsActive ? false : ground ? true : (host.camera.radius ?? 1120) < 1040;
	const groundOn = ground && Boolean(host.layers && host.layers.ground);
	host.scene.meshes.forEach((mesh) => {
		const md = mesh.metadata;
		if (md && md.labelKind === "body") {
			mesh.setEnabled(showBody && !(groundOn && bodyBelowHorizon(md.bodyMesh)));
		} else if (md && ((md.labelKind && SKY_REGION_LABEL_KINDS.has(md.labelKind)) || md.groundAnchor)) {
			const hide = groundOn && bodyBelowHorizon(md.groundAnchor || mesh);
			if (mesh.isVisible === hide) {
				mesh.isVisible = !hide;
			}
		}
	});
}

export function applyGridLodImpl(host: RendererHost): void {
	if (!host.camera || !host.scene) return;
	if (!host.layers || (!host.layers.horizontalGrid && !host.layers.equatorialGrid && !host.layers.eclipticGrid)) {
		if (host._gridLodFactor !== undefined && host._gridLodFactor !== 1) {
			host._resetGridLod();
		}
		return;
	}
	let factor = 1;
	if (host.viewMode === "orbit") {
		const r = host.camera.radius || 1120;
		factor = clamp(1 - (r - 1120) / 1600, 0.3, 1);
	} else {
		const fov = host.camera.fov || 1.08;
		factor = fov <= 1.08 ? 1 : clamp(1 - ((fov - 1.08) / (GROUND_MAX_FOV - 1.08)) * 0.7, 0.3, 1);
	}
	if (host._gridLodFactor !== undefined && Math.abs(host._gridLodFactor - factor) < 0.02) return;
	host._gridLodFactor = factor;
	host.scene.meshes.forEach((mesh) => {
		const md = mesh.metadata;
		if (md && md.gridKey && md.lodFine && Number.isFinite(md.baseAlpha)) {
			mesh.alpha = (md.baseAlpha as number) * factor;
		}
	});
}

export function resetGridLodImpl(host: RendererHost): void {
	host._gridLodFactor = 1;
	host.scene?.meshes.forEach((mesh) => {
		const md = mesh.metadata;
		if (md && md.gridKey && md.lodFine && Number.isFinite(md.baseAlpha)) {
			mesh.alpha = md.baseAlpha as number;
		}
	});
}

export function applyModeBoundVisibilityImpl(host: RendererHost): void {
	(host.projectableLines || []).forEach((item) => {
		if (item && item.mesh && item.visibilityMode) {
			item.mesh.setEnabled(host.layerAllowsMesh(item.mesh) && shouldShowModeBoundItem(item, host.viewMode, host.showBelowHorizon()));
		}
	});
	(host.projectableMeshes || []).forEach((item) => {
		if (item && item.mesh && item.visibilityMode) {
			item.mesh.setEnabled(host.layerAllowsMesh(item.mesh) && shouldShowModeBoundItem(item, host.viewMode, host.showBelowHorizon()));
		}
	});
}

export function applyGridGroupVisibilityImpl(host: RendererHost, group: BabylonTransformNode, on: boolean): void {
	group.setEnabled(Boolean(on));
	if (on) {
		group.getChildMeshes().forEach((m) => {
			if (m.metadata && m.metadata.labelKind === "gridCoord") {
				m.setEnabled(Boolean(host.layers.coordLabels));
			}
		});
	}
}

export function applyLayerVisibilityImpl(host: RendererHost): void {
	host.groups.forEach((group) => {
		const g = group.name;
		if (g.indexOf("stars-layer") === 0 || g.indexOf("bright-stars-layer") === 0) {
			group.setEnabled(Boolean(host.layers.stars));
		} else if (g.indexOf("body-layer") === 0) {
			group.setEnabled(Boolean(host.layers.bodies));
		} else if (g.indexOf("overlay-layer") === 0) {
			group.setEnabled(true);
			group.getChildMeshes().forEach((mesh) => {
				if (mesh.name.indexOf("horizon") >= 0 || mesh.name.indexOf("meridian") >= 0) mesh.setEnabled(Boolean(host.layers.horizon));
				else if (mesh.name.indexOf("equator") >= 0) mesh.setEnabled(Boolean(host.layers.equator));
				else if (mesh.name.indexOf("ecliptic") >= 0) mesh.setEnabled(Boolean(host.layers.ecliptic));
				else if (mesh.name.indexOf("house") >= 0) mesh.setEnabled(Boolean(host.layers.houses));
			});
		} else if (g.indexOf("su28-layer") === 0) group.setEnabled(Boolean(host.layers.su28));
		else if (g.indexOf("su28-sector-layer") === 0) group.setEnabled(Boolean(host.layers.su28Sectors));
		else if (g.indexOf("zodiac-sector-layer") === 0) group.setEnabled(Boolean(host.layers.zodiacSectors));
		else if (g.indexOf("beidou-layer") === 0) group.setEnabled(Boolean(host.layers.beidou));
		else if (g.indexOf("grid-horizontal-layer") === 0) host.applyGridGroupVisibility(group, host.layers.horizontalGrid);
		else if (g.indexOf("grid-equatorial-layer") === 0) host.applyGridGroupVisibility(group, host.layers.equatorialGrid);
		else if (g.indexOf("grid-ecliptic-layer") === 0) host.applyGridGroupVisibility(group, host.layers.eclipticGrid);
		else if (g.indexOf("grid-su28-layer") === 0) group.setEnabled(Boolean(host.layers.su28Grid));
		else if (g.indexOf("scale-equator-layer") === 0) group.setEnabled(Boolean(host.layers.raHourScale));
		else if (g.indexOf("scale-ecliptic-layer") === 0) group.setEnabled(Boolean(host.layers.eclipticDegreeScale));
		else if (g.indexOf("scale-horizon-layer") === 0) group.setEnabled(Boolean(host.layers.azimuthScale));
		else if (g.indexOf("scale-meridian-layer") === 0) group.setEnabled(Boolean(host.layers.altitudeScale));
		else if (g.indexOf("galactic-layer") === 0) group.setEnabled(Boolean(host.layers.galacticEquator));
		else if (g.indexOf("precession-layer") === 0) group.setEnabled(Boolean(host.layers.precessionCircle));
		else if (g.indexOf("analemma-layer") === 0) group.setEnabled(Boolean(host.layers.analemma));
		else if (g.indexOf("sanyuan-layer") === 0) group.setEnabled(Boolean(host.layers.threeEnclosures));
		else if (g.indexOf("constellation-line-layer") === 0) group.setEnabled(Boolean(host.layers.constellationLines));
		else if (g.indexOf("constellation-bound-layer") === 0) group.setEnabled(Boolean(host.layers.constellationBounds));
		else if (g.indexOf("milkyway-layer") === 0) group.setEnabled(Boolean(host.layers.milkyWay));
		else if (g.indexOf("starname-layer") === 0) group.setEnabled(Boolean(host.layers.starNames));
		else if (g.indexOf("asterism-xingguan-layer") === 0) group.setEnabled(Boolean(host.layers.xingguan));
		else if (g.indexOf("asterism-trails-layer") === 0) group.setEnabled(Boolean(host.layers.planetTrails));
		else if (g.indexOf("pole-layer") === 0) {
			group.setEnabled(true);
			group.getChildMeshes().forEach((m) => {
				const tag = m.metadata?.poleId || m.name || "";
				const on =
					tag.indexOf("ecliptic-pole") >= 0
						? host.layers.eclipticPoles
						: tag.indexOf("galactic-pole") >= 0
							? host.layers.galacticPoles
							: host.layers.celestialPoles;
				m.setEnabled(Boolean(on));
			});
		}
	});
	host.applyModeBoundVisibility();
	host.updateMilkyWayGlowState();
}

export function layerAllowsMeshImpl(host: RendererHost, mesh: BabylonMesh | null | undefined): boolean {
	if (!mesh) return true;
	const name = mesh.name || "";
	const parentName = mesh.parent?.name || "";
	if (parentName.indexOf("overlay-layer") === 0) {
		if (name.indexOf("horizon") >= 0 || name.indexOf("meridian") >= 0) return Boolean(host.layers.horizon);
		if (name.indexOf("equator") >= 0) return Boolean(host.layers.equator);
		if (name.indexOf("ecliptic") >= 0) return Boolean(host.layers.ecliptic);
		if (name.indexOf("house") >= 0) return Boolean(host.layers.houses);
	}
	if (parentName.indexOf("su28-sector-layer") === 0) return Boolean(host.layers.su28Sectors);
	if (parentName.indexOf("zodiac-sector-layer") === 0) return Boolean(host.layers.zodiacSectors);
	const md = mesh.metadata || {};
	if (md.gridKey) {
		if (md.labelKind === "gridCoord") return Boolean(host.layers[md.gridKey]) && Boolean(host.layers.coordLabels);
		return Boolean(host.layers[md.gridKey]);
	}
	if (parentName.indexOf("scale-equator-layer") === 0) return Boolean(host.layers.raHourScale);
	if (parentName.indexOf("scale-ecliptic-layer") === 0) return Boolean(host.layers.eclipticDegreeScale);
	if (parentName.indexOf("scale-horizon-layer") === 0) return Boolean(host.layers.azimuthScale);
	if (parentName.indexOf("scale-meridian-layer") === 0) return Boolean(host.layers.altitudeScale);
	if (parentName.indexOf("galactic-layer") === 0) return Boolean(host.layers.galacticEquator);
	if (parentName.indexOf("milkyway-layer") === 0) return Boolean(host.layers.milkyWay);
	if (parentName.indexOf("precession-layer") === 0) return Boolean(host.layers.precessionCircle);
	if (parentName.indexOf("analemma-layer") === 0) return Boolean(host.layers.analemma);
	if (parentName.indexOf("sanyuan-layer") === 0) return Boolean(host.layers.threeEnclosures);
	if (parentName.indexOf("constellation-line-layer") === 0) return Boolean(host.layers.constellationLines);
	if (parentName.indexOf("constellation-bound-layer") === 0) return Boolean(host.layers.constellationBounds);
	if (parentName.indexOf("starname-layer") === 0) return Boolean(host.layers.starNames);
	if (parentName.indexOf("asterism-xingguan-layer") === 0) return Boolean(host.layers.xingguan);
	if (parentName.indexOf("asterism-trails-layer") === 0) return Boolean(host.layers.planetTrails);
	if (parentName.indexOf("pole-layer") === 0) {
		const tag = md.poleId || name || "";
		if (tag.indexOf("ecliptic-pole") >= 0) return Boolean(host.layers.eclipticPoles);
		if (tag.indexOf("galactic-pole") >= 0) return Boolean(host.layers.galacticPoles);
		return Boolean(host.layers.celestialPoles);
	}
	return true;
}

const BODY_LABEL_PRIORITY: Record<string, number> = {
	Sun: 100, Moon: 96, Jupiter: 88, Venus: 86, Saturn: 84,
	Mars: 82, Mercury: 78, Uranus: 62, Neptune: 58, Pluto: 52,
};

export function getTelemetrySnapshotImpl(host: RendererHost): PlanetariumTelemetry | null {
	if (!host.camera || !host.scene || !host.engine || !host.canvas) return null;
	const B = requireBabylon();
	const forward = host.camera.getForwardRay ? host.camera.getForwardRay(1).direction : new B.Vector3(0, 0, 1);
	const dir = skyDirectionFromVector(forward);
	const azimuthDeg = (dir ? northBasedAzimuth(dir.azimuth) : null) ?? 180;
	const altitudeDeg = dir ? dir.altitudeAppa : 0;
	const fovDeg = radToDeg(host.camera.fov || 1.08);
	const zoomPercent =
		host.viewMode === "orbit"
			? Math.round((1120 / Math.max(80, host.camera.radius || 1120)) * 100)
			: Math.round((1.08 / Math.max(0.18, host.camera.fov || 1.08)) * 100);
	let eclipticLonDeg: number | null = null;
	if (dir) {
		const jd = host._readoutJd || 2451545;
		const obs = host._readoutObserver || { lat: 0, lon: 0 };
		const eq = horizontalToEquatorial(dir.altitudeAppa, dir.azimuth, jd, obs, false);
		if (eq) {
			const ecl = equatorialToEcliptic(eq.ra, eq.decl, jd);
			if (ecl) eclipticLonDeg = ecl.lon;
		}
	}
	const projectedBodies: ProjectedBodyTelemetry[] = [];
	const bodiesOn = !host.layers || host.layers.bodies !== false;
	const groundBlocking = host.viewMode === "ground" && (!host.layers || host.layers.ground !== false);
	const renderW = host.engine.getRenderWidth() || 1;
	const renderH = host.engine.getRenderHeight() || 1;
	const cssW = host.canvas.clientWidth || renderW;
	const cssH = host.canvas.clientHeight || renderH;
	if (bodiesOn && host.camera.viewport && cssW > 0 && cssH > 0) {
		const viewport = host.camera.viewport.toGlobal(renderW, renderH);
		const transform = host.scene.getTransformMatrix();
		const sx = cssW / renderW;
		const sy = cssH / renderH;
		const seenIds = new Set<string>();
		Object.keys(host.bodyMeshes || {}).forEach((key) => {
			const mesh = host.bodyMeshes[key];
			const body = mesh?.metadata?.body;
			if (!body || !body.id || !ALWAYS_LABELED_BODY_IDS.has(body.id) || seenIds.has(body.id)) return;
			seenIds.add(body.id);
			if (!mesh.isEnabled || !mesh.isEnabled()) return;
			if (groundBlocking && body.visible === false && !(Number(body.altitudeAppa) > -1.5)) return;
			const worldPos = mesh.getAbsolutePosition ? mesh.getAbsolutePosition() : mesh.position;
			if (!worldPos) return;
			const p = B.Vector3.Project(worldPos, B.Matrix.Identity(), transform, viewport);
			if (!p || !Number.isFinite(p.x) || !Number.isFinite(p.y) || p.z < 0 || p.z > 1) return;
			const cx = p.x * sx;
			const cy = p.y * sy;
			if (cx < -30 || cx > cssW + 30 || cy < -30 || cy > cssH + 30) return;
			projectedBodies.push({
				id: body.id,
				label: bodyName(body),
				x: cx,
				y: cy,
				priority: BODY_LABEL_PRIORITY[body.id] || 50,
				body,
			});
		});
	}
	return {
		viewMode: host.viewMode,
		azimuthDeg,
		altitudeDeg,
		fovDeg,
		zoomPercent,
		eclipticLonDeg,
		width: cssW,
		height: cssH,
		projectedBodies,
	};
}

export function emitTelemetryIfNeededImpl(host: RendererHost, force = false): void {
	if (!host.onTelemetry || host.disposed) return;
	const t = nowMs();
	if (!force && host._lastTelemetryAt && t - host._lastTelemetryAt < 75) return;
	host._lastTelemetryAt = t;
	const snap = host.getTelemetrySnapshot();
	if (snap) host.onTelemetry(snap);
}

export function renderTickImpl(host: RendererHost): void {
	if (!host.scene) return;
	const t = nowMs();
	if (host._onDemand) {
		const live =
			host._renderRequested ||
			host._playing ||
			Boolean(host.scene.animatables && host.scene.animatables.length > 0) ||
			t < host._settleUntil;
		if (!live && host._lastIdleRender && t - host._lastIdleRender < PLANETARIUM_IDLE_FRAME_MS) {
			return;
		}
		host._renderRequested = false;
		host._lastIdleRender = t;
	}
	host.updateGroundScenePosition();
	host.applyLabelVisibility();
	host.applyGridLod();
	if (host._selectionReticle && host._selectionReticle.isEnabled()) {
		host.updateSelectionReticlePosition();
		if (!host.prefersReducedMotion()) {
			const s = 1 + 0.08 * Math.sin(t * 0.005);
			host._selectionReticle.scaling.set(s, s, s);
		}
	}
	host.scene.render();
	host._emitTelemetryIfNeeded(false);
	if (host.onMetrics && host.engine) {
		if (!host._metricsThrottle || !host._lastMetricEmit || t - host._lastMetricEmit >= 500) {
			host._lastMetricEmit = t;
			const fps = Math.round(host.engine.getFps());
			host.onMetrics({
				fps: Number.isFinite(fps) ? Math.min(240, Math.max(0, fps)) : 0,
				meshes: host.scene.meshes.length,
			});
		}
	}
}

export function startRenderLoopImpl(host: RendererHost): void {
	if (host._loopRunning || !host.engine) return;
	if (!host._boundRenderTick) {
		host._boundRenderTick = host._renderTick.bind(host);
	}
	host.engine.runRenderLoop(host._boundRenderTick);
	host._loopRunning = true;
}

export function stopRenderLoopImpl(host: RendererHost): void {
	if (!host.engine) {
		host._loopRunning = false;
		return;
	}
	if (host._boundRenderTick) {
		host.engine.stopRenderLoop(host._boundRenderTick);
	} else {
		host.engine.stopRenderLoop();
	}
	host._loopRunning = false;
}

export function renderOnceImpl(host: RendererHost): void {
	if (!host.scene || !host.engine) return;
	host.updateGroundScenePosition();
	host.applyLabelVisibility();
	host.applyGridLod();
	host.scene.render();
	host._renderRequested = false;
	host._lastIdleRender = nowMs();
}

export function markCameraSettleImpl(host: RendererHost): void {
	host._settleUntil = nowMs() + PLANETARIUM_SETTLE_MS;
}

export function setPlayingImpl(host: RendererHost, playing: boolean): void {
	host._playing = Boolean(playing);
	if (playing) host._renderRequested = true;
}
