// Ray picking for catalog stars, angular-separation measurement tool, and blank-sky coordinate readout.

import { pointerLocalRatio } from "../planetariumHelpers";
import { nearestPointToRay, starDisplayLabel } from "../planetariumStarSearch";
import { LINE_RADIUS, STAR_RADIUS } from "../planetariumConstants";
import {
	angularSeparationDeg,
	clamp,
	equatorialToEcliptic,
	formatDeg,
	horizontalToEquatorial,
	observerFromData,
	skyDirectionFromVector,
} from "../planetariumMath";
import { bodyName, formatRa } from "../planetariumFormatters";
import {
	requireBabylon,
	type BabylonMesh,
	type BabylonRay,
	type BabylonVector3,
} from "../babylonTypes";
import type { CelestialItem, SkyReadoutInfo } from "../planetariumTypes";
import { toSkyVector, type RendererHost } from "./rendererContext";

export function pickXYImpl(host: RendererHost): { x: number; y: number } {
	const scene = host.scene!;
	if (host._pointerDomainPatched) {
		return { x: scene.pointerX, y: scene.pointerY };
	}
	const k = host.canvas ? pointerLocalRatio(host.canvas) : { kx: 1, ky: 1 };
	return { x: scene.pointerX * k.kx, y: scene.pointerY * k.ky };
}

export function pickNearestStarImpl(host: RendererHost): CelestialItem | null {
	if (!host.camera || !host.scene || !host.starCatalog || !host.starCatalog.length || !host.onPick) {
		return null;
	}
	if (host.layers && host.layers.stars === false) {
		return null;
	}
	const B = requireBabylon();
	let ray: BabylonRay | null = null;
	try {
		const pxy = host.pickXY();
		ray = host.scene.createPickingRay(pxy.x, pxy.y, B.Matrix.Identity(), host.camera);
	} catch {
		ray = null;
	}
	if (!ray) return null;

	const particles = host.starPcs?.particles ?? null;
	const wm = host.starMesh ? host.starMesh.getWorldMatrix() : null;
	const pts: Array<{ x: number; y: number; z: number; star: CelestialItem }> = [];
	for (let i = 0; i < host.starCatalog.length; i += 1) {
		const star = host.starCatalog[i];
		let p: BabylonVector3;
		if (particles && particles[i] && particles[i].position) {
			p = wm ? B.Vector3.TransformCoordinates(particles[i].position, wm) : particles[i].position;
		} else {
			p = toSkyVector(star, STAR_RADIUS);
		}
		pts.push({ x: p.x, y: p.y, z: p.z, star });
	}
	const hit = nearestPointToRay(ray.origin, ray.direction, pts, 1.8);
	if (hit && hit.star) {
		const enriched: CelestialItem = { ...hit.star, kind: "catalogStar", layer: "stars" };
		const label = starDisplayLabel(hit.star);
		if (label) enriched.displayName = label;
		host.onPick(enriched);
		return enriched;
	}
	return null;
}

export function setMeasureModeImpl(host: RendererHost, on: boolean): void {
	host.measureMode = Boolean(on);
	if (!host.measureMode) {
		host.measureFirst = null;
		host.clearMeasureMeshes();
		host.onMeasure?.(null);
	}
}

export function clearMeasureMeshesImpl(host: RendererHost): void {
	(host.measureMeshes || []).forEach((m) => {
		try { m.dispose(); } catch { /* ignore */ }
	});
	host.measureMeshes = [];
}

export function measurePointFromTapImpl(
	host: RendererHost,
	hitMesh: BabylonMesh | null | undefined,
	hitBody: CelestialItem | null,
): { vector: BabylonVector3; label: string; readout?: SkyReadoutInfo } | null {
	const B = requireBabylon();
	if (hitBody && hitMesh && hitMesh.position) {
		const v = hitMesh.position.clone();
		return { vector: v.normalize(), label: bodyName(hitBody) };
	}
	const readout = host.skyReadoutFromPointer();
	if (!readout) return null;
	const v = new B.Vector3(readout.vector.x, readout.vector.y, readout.vector.z);
	const label = `赤经 ${formatRa(readout.ra)} 赤纬 ${formatDeg(readout.decl)}`;
	return { vector: v, label, readout };
}

export function handleMeasureTapImpl(
	host: RendererHost,
	hitMesh: BabylonMesh | null | undefined,
	hitBody: CelestialItem | null,
): void {
	const point = host.measurePointFromTap(hitMesh, hitBody);
	if (!point || !point.vector) return;
	if (host.measureFirst && host.measureFirst.done) {
		host.measureFirst = null;
		host.clearMeasureMeshes();
		host.onMeasure?.(null);
	}
	if (!host.measureFirst) {
		host.measureFirst = { vector: point.vector, label: point.label, done: false };
		host.clearMeasureMeshes();
		host.drawMeasureMarker(point.vector);
		host.onMeasure?.({ stage: "first", startLabel: point.label });
		return;
	}
	const sep = angularSeparationDeg(host.measureFirst.vector, point.vector);
	host.measureFirst.done = true;
	host.drawMeasureMarker(point.vector);
	host.drawMeasureArc(host.measureFirst.vector, point.vector);
	host.onMeasure?.({
		stage: "done",
		startLabel: host.measureFirst.label,
		endLabel: point.label,
		separation: sep,
	});
}

export function drawMeasureMarkerImpl(host: RendererHost, unitVec: BabylonVector3): void {
	try {
		const B = requireBabylon();
		const scene = host.scene!;
		const ring = B.MeshBuilder.CreateTorus(
			`planetarium-measure-mark-${host.measureMeshes.length}`,
			{ diameter: 18, thickness: 1.3, tessellation: 40 },
			scene,
		);
		ring.position = unitVec.scale(LINE_RADIUS + 4);
		ring.billboardMode = B.Mesh.BILLBOARDMODE_ALL;
		ring.isPickable = false;
		ring.renderingGroupId = 3;
		const mat = new B.StandardMaterial(`planetarium-measure-mark-mat-${host.measureMeshes.length}`, scene);
		mat.emissiveColor = new B.Color3(0.4, 0.92, 0.78);
		mat.disableLighting = true;
		mat.alpha = 0.95;
		ring.material = mat;
		host.measureMeshes.push(ring);
	} catch {
		// Marker creation failure does not affect measurement value.
	}
}

export function drawMeasureArcImpl(host: RendererHost, a: BabylonVector3, b: BabylonVector3): void {
	try {
		const B = requireBabylon();
		const na = a.clone().normalize();
		const nb = b.clone().normalize();
		const dot = clamp(na.x * nb.x + na.y * nb.y + na.z * nb.z, -1, 1);
		const omega = Math.acos(dot);
		const pts: BabylonVector3[] = [];
		const SEG = 64;
		if (omega < 1e-4) {
			pts.push(na.scale(LINE_RADIUS + 4));
			pts.push(nb.scale(LINE_RADIUS + 4));
		} else {
			const sinOmega = Math.sin(omega);
			for (let i = 0; i <= SEG; i += 1) {
				const t = i / SEG;
				const w1 = Math.sin((1 - t) * omega) / sinOmega;
				const w2 = Math.sin(t * omega) / sinOmega;
				const v = new B.Vector3(na.x * w1 + nb.x * w2, na.y * w1 + nb.y * w2, na.z * w1 + nb.z * w2).normalize();
				pts.push(v.scale(LINE_RADIUS + 4));
			}
		}
		const arc = B.MeshBuilder.CreateLines("planetarium-measure-arc", { points: pts }, host.scene!);
		arc.color = new B.Color3(0.4, 0.92, 0.78);
		arc.alpha = 0.9;
		arc.isPickable = false;
		arc.renderingGroupId = 3;
		host.measureMeshes.push(arc);
	} catch {
		// Arc drawing failure does not affect measurement value.
	}
}

export function emitSkyReadoutImpl(host: RendererHost): void {
	if (!host.onSkyReadout) return;
	const readout = host.skyReadoutFromPointer();
	if (readout) host.onSkyReadout(readout);
}

export function skyReadoutFromPointerImpl(host: RendererHost): SkyReadoutInfo | null {
	if (!host.camera || !host.scene) return null;
	const B = requireBabylon();
	let ray: BabylonRay | null = null;
	try {
		const pxy = host.pickXY();
		ray = host.scene.createPickingRay(pxy.x, pxy.y, B.Matrix.Identity(), host.camera);
	} catch {
		ray = null;
	}
	if (!ray || !ray.direction) return null;
	return host.skyReadoutFromVector(ray.direction);
}

export function skyReadoutFromVectorImpl(host: RendererHost, vec: BabylonVector3): SkyReadoutInfo | null {
	if (!vec) return null;
	const dir = vec.clone ? vec.clone() : vec;
	const unit = dir.normalize ? dir.normalize() : dir;
	const horiz = skyDirectionFromVector(unit);
	if (!horiz) return null;
	const jd =
		host._readoutJd !== undefined && host._readoutJd !== null
			? host._readoutJd
			: host.lastData?.observer?.jd || 2451545;
	const observer = host._readoutObserver || observerFromData(host.lastData?.observer);
	const applyRefraction = host.refractionActive();
	const eq = horizontalToEquatorial(horiz.altitudeAppa, horiz.azimuth, jd, observer, applyRefraction);
	const ecl = eq ? equatorialToEcliptic(eq.ra, eq.decl, jd) : null;
	return {
		vector: { x: unit.x, y: unit.y, z: unit.z },
		altitudeAppa: horiz.altitudeAppa,
		azimuth: horiz.azimuth,
		ra: eq ? eq.ra : null,
		decl: eq ? eq.decl : null,
		eclLon: ecl ? ecl.lon : null,
		eclLat: ecl ? ecl.lat : null,
	};
}

export function setReadoutContextImpl(
	host: RendererHost,
	jd: number,
	observer?: { lat: number; lon: number; jd?: number } | null,
): void {
	if (Number.isFinite(Number(jd))) {
		host._readoutJd = Number(jd);
	}
	if (observer) {
		host._readoutObserver = observer;
	}
}
