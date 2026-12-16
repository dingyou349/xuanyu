// Smooth camera fly-to, reset, zoom, target tracking, selection reticle, and locate pulse.

import { projectedEquatorialItem } from "../planetariumProjection";
import { findStarByName, starDisplayLabel } from "../planetariumStarSearch";
import {
	GROUND_MAX_FOV,
	GROUND_MIN_FOV,
	ORBIT_MAX_RADIUS,
	ORBIT_MIN_RADIUS,
	STAR_RADIUS,
} from "../planetariumConstants";
import {
	cameraRotationForDirection,
	clamp,
	easeInOutCubic,
	lerpNumber,
	nowMs,
} from "../planetariumMath";
import { getBabylon, requireBabylon, type BabylonMesh } from "../babylonTypes";
import type { CelestialItem } from "../planetariumTypes";
import {
	toSkyVector,
	type CameraFlyOptions,
	type RendererHost,
	type SelectedTargetState,
} from "./rendererContext";

export function cancelFlyToImpl(host: RendererHost): void {
	if (host._flyAnim) {
		if (host._flyAnim.rafId) {
			cancelAnimationFrame(host._flyAnim.rafId);
		}
		host._flyAnim.cancelled = true;
		host._flyAnim = null;
	}
}

export function animateCameraFlyImpl(host: RendererHost, opts: CameraFlyOptions): void {
	host._cancelFlyTo();
	if (!host.camera || host.disposed) return;
	const B = requireBabylon();
	const duration = host.prefersReducedMotion() ? 0 : opts.duration || 480;
	const onComplete = opts.onComplete;

	if (host.viewMode === "orbit") {
		const startTarget = host.camera.target ? host.camera.target.clone() : B.Vector3.Zero();
		const startAlpha = host.camera.alpha ?? 0;
		const startBeta = host.camera.beta ?? Math.PI * 0.42;
		const startRadius = host.camera.radius ?? 1120;
		const endTarget = opts.target || B.Vector3.Zero();
		const endAlpha = opts.alpha !== undefined ? opts.alpha : startAlpha;
		const endBeta = opts.beta !== undefined ? opts.beta : startBeta;
		const endRadius = opts.radius !== undefined ? opts.radius : startRadius;
		if (duration <= 0) {
			host.camera.target = endTarget;
			host.camera.alpha = endAlpha;
			host.camera.beta = endBeta;
			host.camera.radius = endRadius;
			onComplete?.();
			host._emitTelemetryIfNeeded(true);
			host.requestRender();
			return;
		}
		const anim = { cancelled: false, rafId: 0 };
		host._flyAnim = anim;
		const started = nowMs();
		const step = () => {
			if (anim.cancelled || host.disposed || !host.camera || host.viewMode !== "orbit") return;
			const t = easeInOutCubic((nowMs() - started) / duration);
			host.camera.target = B.Vector3.Lerp(startTarget, endTarget, t);
			host.camera.alpha = lerpNumber(startAlpha, endAlpha, t);
			host.camera.beta = lerpNumber(startBeta, endBeta, t);
			host.camera.radius = lerpNumber(startRadius, endRadius, t);
			host.markCameraSettle();
			host.requestRender();
			host._emitTelemetryIfNeeded(false);
			if (t < 1) {
				anim.rafId = requestAnimationFrame(step);
			} else {
				if (host._flyAnim === anim) host._flyAnim = null;
				onComplete?.();
				host._emitTelemetryIfNeeded(true);
			}
		};
		anim.rafId = requestAnimationFrame(step);
		return;
	}

	const startRx = host.camera.rotation.x;
	const startRy = host.camera.rotation.y;
	const startFov = host.camera.fov || 1.08;
	const endRx = opts.rotX !== undefined ? opts.rotX : startRx;
	const endRy = opts.rotY !== undefined ? opts.rotY : startRy;
	const endFov = opts.fov !== undefined ? opts.fov : startFov;
	if (duration <= 0) {
		host.camera.rotation.x = endRx;
		host.camera.rotation.y = endRy;
		host.camera.fov = endFov;
		onComplete?.();
		host._emitTelemetryIfNeeded(true);
		host.requestRender();
		return;
	}
	const anim = { cancelled: false, rafId: 0 };
	host._flyAnim = anim;
	const started = nowMs();
	const step = () => {
		if (anim.cancelled || host.disposed || !host.camera || host.viewMode !== "ground") return;
		const t = easeInOutCubic((nowMs() - started) / duration);
		host.camera.rotation.x = lerpNumber(startRx, endRx, t);
		host.camera.rotation.y = lerpNumber(startRy, endRy, t);
		host.camera.fov = lerpNumber(startFov, endFov, t);
		host.markCameraSettle();
		host.requestRender();
		host._emitTelemetryIfNeeded(false);
		if (t < 1) {
			anim.rafId = requestAnimationFrame(step);
		} else {
			if (host._flyAnim === anim) host._flyAnim = null;
			onComplete?.();
			host._emitTelemetryIfNeeded(true);
		}
	};
	anim.rafId = requestAnimationFrame(step);
}

export function resetViewImpl(host: RendererHost): void {
	if (!host.camera) return;
	const B = requireBabylon();
	host.setTargetTracking(false);
	if (host.viewMode === "orbit") {
		host._animateCameraFly({
			target: B.Vector3.Zero(),
			alpha: Math.PI * 1.25,
			beta: Math.PI * 0.42,
			radius: 1120,
			duration: 480,
		});
		return;
	}
	const rot = cameraRotationForDirection(new B.Vector3(0, 110, 760));
	let ry = rot.y;
	while (ry - host.camera.rotation.y > Math.PI) ry -= 2 * Math.PI;
	while (ry - host.camera.rotation.y < -Math.PI) ry += 2 * Math.PI;
	host._animateCameraFly({ rotX: rot.x, rotY: ry, fov: 1.08, duration: 480 });
}

export function zoomByImpl(host: RendererHost, factor: number): void {
	if (!host.camera) return;
	host.markCameraSettle();
	if (host.viewMode === "orbit") {
		host.camera.radius = clamp((host.camera.radius ?? 1120) * (factor < 0 ? 1.18 : 0.84), ORBIT_MIN_RADIUS, ORBIT_MAX_RADIUS);
	} else {
		host.camera.fov = clamp(host.camera.fov * (factor < 0 ? 1.16 : 0.84), GROUND_MIN_FOV, GROUND_MAX_FOV);
	}
	host.requestRender();
	host._emitTelemetryIfNeeded(true);
}

export function setTargetTrackingImpl(
	host: RendererHost,
	locked: boolean,
	itemOrStar?: CelestialItem | SelectedTargetState | null,
): boolean {
	if (!host.camera) return false;
	if (!locked) {
		host._followMesh = null;
		host._followStar = null;
		host.camera.lockedTarget = null;
		host.onTrackingChange?.(false);
		return false;
	}
	const target = itemOrStar || host._selectedTarget;
	if (!target) return false;
	const maybeMesh = "mesh" in target && target.mesh ? (target.mesh as BabylonMesh) : null;
	const mesh: BabylonMesh | undefined =
		maybeMesh ||
		(target.id ? host.bodyMeshes[target.id] : undefined) ||
		(target.name ? host.bodyMeshes[target.name] : undefined);
	if (mesh) {
		host._followMesh = mesh;
		host._followStar = null;
		host.camera.lockedTarget = mesh;
		host.onTrackingChange?.(true);
		return true;
	}
	if (target.ra !== undefined && target.decl !== undefined && host._followerMesh) {
		host._followStar = { ra: target.ra, decl: target.decl, name: target.name, hipId: target.hipId, id: target.id };
		host._followMesh = host._followerMesh;
		const pos = toSkyVector(target, STAR_RADIUS);
		host._followerMesh.position.copyFrom(pos);
		host.camera.lockedTarget = host._followerMesh;
		host.onTrackingChange?.(true);
		return true;
	}
	return false;
}

export function setSelectionHighlightImpl(
	host: RendererHost,
	mesh: BabylonMesh | null,
	item: CelestialItem | null,
): void {
	if (!item && !mesh) {
		host._selectedTarget = null;
		host._selectionReticle?.setEnabled(false);
		return;
	}
	host._selectedTarget = { ...(item || {}), mesh: mesh || null };
	host.ensureSelectionReticle();
	host.updateSelectionReticlePosition();
	host.requestRender();
}

export function ensureSelectionReticleImpl(host: RendererHost): void {
	const B = getBabylon();
	if (host._selectionReticle || !host.scene || !B) return;
	try {
		const scene = host.scene;
		const node = new B.TransformNode("planetarium-selection-reticle", scene);
		const outer = B.MeshBuilder.CreateTorus("planetarium-reticle-outer", { diameter: 26, thickness: 1.5, tessellation: 48 }, scene);
		outer.rotation.x = Math.PI / 2;
		outer.isPickable = false;
		outer.renderingGroupId = 3;
		outer.parent = node;
		const outerMat = new B.StandardMaterial("planetarium-reticle-outer-mat", scene);
		outerMat.emissiveColor = new B.Color3(0.85, 0.42, 0.34);
		outerMat.disableLighting = true;
		outerMat.alpha = 0.88;
		outer.material = outerMat;

		const inner = B.MeshBuilder.CreateTorus("planetarium-reticle-inner", { diameter: 18, thickness: 1.1, tessellation: 48 }, scene);
		inner.rotation.x = Math.PI / 2;
		inner.isPickable = false;
		inner.renderingGroupId = 3;
		inner.parent = node;
		const innerMat = new B.StandardMaterial("planetarium-reticle-inner-mat", scene);
		innerMat.emissiveColor = new B.Color3(0.91, 0.77, 0.48);
		innerMat.disableLighting = true;
		innerMat.alpha = 0.92;
		inner.material = innerMat;

		node.billboardMode = B.Mesh.BILLBOARDMODE_ALL;
		host._selectionReticle = node;
	} catch {
		// Reticle setup failure does not block selection.
	}
}

export function updateSelectionReticlePositionImpl(host: RendererHost): void {
	if (!host._selectionReticle || !host._selectedTarget) {
		host._selectionReticle?.setEnabled(false);
		return;
	}
	const t = host._selectedTarget;
	const mesh =
		t.mesh && !t.mesh.isDisposed?.()
			? t.mesh
			: (t.id ? host.bodyMeshes[t.id] : undefined) || (t.name ? host.bodyMeshes[t.name] : undefined);
	if (mesh && mesh.position) {
		host._selectionReticle.position.copyFrom(mesh.position);
		host._selectionReticle.setEnabled(true);
		return;
	}
	if (host._followStar && host._followerMesh) {
		host._selectionReticle.position.copyFrom(host._followerMesh.position);
		host._selectionReticle.setEnabled(true);
		return;
	}
	if (t.ra !== undefined && t.decl !== undefined) {
		const jd = host._readoutJd || 2451545;
		const obs = host._readoutObserver || { lat: 0, lon: 0 };
		const p = projectedEquatorialItem(t, jd, obs, host.refractionActive());
		if (p) {
			host._selectionReticle.position.copyFrom(toSkyVector(p, STAR_RADIUS));
			host._selectionReticle.setEnabled(true);
			return;
		}
	}
	host._selectionReticle.setEnabled(false);
}

export function flyToImpl(
	host: RendererHost,
	itemOrKey: string | CelestialItem | null | undefined,
	opts: { lock?: boolean; fov?: number } = {},
): CelestialItem | boolean {
	if (!itemOrKey || !host.camera) return false;
	const B = requireBabylon();
	let mesh: BabylonMesh | null = null;
	let starHit: CelestialItem | null = null;
	if (typeof itemOrKey === "string") {
		const key = itemOrKey.trim();
		mesh = host.bodyMeshes[key] || null;
		if (!mesh) {
			const found = Object.keys(host.bodyMeshes).find((name) => name.toLowerCase().indexOf(key.toLowerCase()) >= 0);
			mesh = found ? host.bodyMeshes[found] : null;
		}
		if (!mesh && host.starIndex) {
			starHit = findStarByName(host.starIndex, key);
		}
	} else {
		mesh =
			(itemOrKey.id ? host.bodyMeshes[itemOrKey.id] : undefined) ||
			(itemOrKey.name ? host.bodyMeshes[itemOrKey.name] : undefined) ||
			(itemOrKey.displayName ? host.bodyMeshes[itemOrKey.displayName] : undefined) ||
			null;
		if (!mesh && itemOrKey.ra !== undefined && itemOrKey.decl !== undefined) {
			starHit = itemOrKey;
		}
	}
	if (!mesh && !starHit) return false;
	const pos = mesh ? mesh.position : toSkyVector(starHit!, STAR_RADIUS);
	const shouldLock = opts.lock !== false;
	const finishTrack = () => {
		if (!host.camera || !shouldLock) return;
		if (mesh) {
			host._followMesh = mesh;
			host._followStar = null;
			host.camera.lockedTarget = mesh;
			host.onTrackingChange?.(true);
		} else if (starHit && host._followerMesh) {
			host._followStar = { ra: starHit.ra, decl: starHit.decl, name: starHit.name, hipId: starHit.hipId, id: starHit.id };
			host._followMesh = host._followerMesh;
			host._followerMesh.position.copyFrom(pos);
			host.camera.lockedTarget = host._followerMesh;
			host.onTrackingChange?.(true);
		}
	};
	if (host.camera.lockedTarget) {
		host.camera.lockedTarget = null;
	}
	if (host.viewMode === "orbit") {
		const n = pos.clone().normalize();
		const beta = clamp(Math.acos(clamp(-n.y, -1, 1)), 0.01, Math.PI - 0.01);
		let alpha = Math.atan2(-n.z, -n.x);
		const curAlpha = host.camera.alpha ?? 0;
		while (alpha - curAlpha > Math.PI) alpha -= 2 * Math.PI;
		while (alpha - curAlpha < -Math.PI) alpha += 2 * Math.PI;
		const radius = clamp((host.camera.radius ?? 1120) * 0.85, ORBIT_MIN_RADIUS, ORBIT_MAX_RADIUS);
		host._animateCameraFly({
			target: B.Vector3.Zero(),
			alpha,
			beta,
			radius,
			duration: 480,
			onComplete: finishTrack,
		});
	} else {
		const rot = cameraRotationForDirection(pos.subtract(host.camera.position));
		let ry = rot.y;
		while (ry - host.camera.rotation.y > Math.PI) ry -= 2 * Math.PI;
		while (ry - host.camera.rotation.y < -Math.PI) ry += 2 * Math.PI;
		host._animateCameraFly({
			rotX: rot.x,
			rotY: ry,
			fov: clamp(opts.fov || 0.62, GROUND_MIN_FOV, GROUND_MAX_FOV),
			duration: 480,
			onComplete: finishTrack,
		});
	}
	const targetMeta = mesh?.metadata?.body ?? null;
	if (mesh) {
		host.setSelectionHighlight(mesh, targetMeta || (typeof itemOrKey === "string" ? null : itemOrKey));
		host.pulseLocate(mesh);
		return targetMeta || true;
	}
	const starResult: CelestialItem = { ...starHit!, kind: "catalogStar", layer: "stars" };
	const starLabel = starDisplayLabel(starHit!);
	if (starLabel) starResult.displayName = starLabel;
	host.setSelectionHighlight(null, starResult);
	return starResult;
}

export function pulseLocateImpl(host: RendererHost, mesh: BabylonMesh): void {
	try {
		if (!mesh || !host.scene) return;
		const B = requireBabylon();
		if (host._locateRing) {
			try { host._locateRing.dispose(); } catch { /* ignore */ }
			host._locateRing = null;
		}
		const ring = B.MeshBuilder.CreateTorus("planetarium-locate-ring", { diameter: 26, thickness: 1.6, tessellation: 48 }, host.scene);
		ring.position.copyFrom(mesh.position);
		ring.billboardMode = B.Mesh.BILLBOARDMODE_ALL;
		ring.isPickable = false;
		ring.renderingGroupId = 3;
		const mat = new B.StandardMaterial("planetarium-locate-mat", host.scene);
		mat.emissiveColor = new B.Color3(0.85, 0.68, 0.36);
		mat.disableLighting = true;
		mat.alpha = 0.9;
		ring.material = mat;
		host._locateRing = ring;
		B.Animation.CreateAndStartAnimation(
			"planetarium-locate-scale",
			ring,
			"scaling",
			60,
			48,
			new B.Vector3(0.3, 0.3, 0.3),
			new B.Vector3(2.4, 2.4, 2.4),
			B.Animation.ANIMATIONLOOPMODE_CONSTANT,
		);
		B.Animation.CreateAndStartAnimation(
			"planetarium-locate-fade",
			mat,
			"alpha",
			60,
			48,
			0.9,
			0,
			B.Animation.ANIMATIONLOOPMODE_CONSTANT,
			undefined,
			() => {
				try { ring.dispose(); } catch { /* ignore */ }
				if (host._locateRing === ring) host._locateRing = null;
			},
		);
	} catch {
		// Locate pulse animation failure does not affect flyTo.
	}
}
