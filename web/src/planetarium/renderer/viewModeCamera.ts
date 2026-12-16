// Ground / orbit view-mode transitions and camera position/target helpers.

import { LINE_RADIUS, OBSERVER_EYE_HEIGHT } from "../planetariumConstants";
import { clamp, easeInOutCubic, lerpNumber, nowMs } from "../planetariumMath";
import {
	requireBabylon,
	type BabylonCamera,
	type BabylonFreeCamera,
	type BabylonVector3,
} from "../babylonTypes";
import type { PlanetariumViewMode } from "../planetariumTypes";
import type { RendererHost } from "./rendererContext";

export function cameraPositionImpl(camera: BabylonCamera | null): BabylonVector3 {
	const B = requireBabylon();
	if (!camera) {
		return B.Vector3.Zero();
	}
	if (camera.globalPosition) {
		return camera.globalPosition.clone();
	}
	return camera.position ? camera.position.clone() : B.Vector3.Zero();
}

export function cameraTargetImpl(camera: BabylonCamera | null, fallbackDistance = LINE_RADIUS): BabylonVector3 {
	const B = requireBabylon();
	if (!camera) {
		return new B.Vector3(0, 80, LINE_RADIUS);
	}
	if (camera.target) {
		return camera.target.clone();
	}
	const position = cameraPositionImpl(camera);
	if (camera.getForwardRay) {
		const ray = camera.getForwardRay(fallbackDistance);
		return position.add(ray.direction.scale(fallbackDistance));
	}
	return position.add(new B.Vector3(0, 0, fallbackDistance));
}

export function setFreeCameraViewImpl(
	camera: BabylonFreeCamera,
	position: BabylonVector3,
	target: BabylonVector3,
	fov: number,
): void {
	camera.position.copyFrom(position);
	camera.setTarget(target);
	camera.fov = fov;
}

export function prepareOrbitDestinationImpl(host: RendererHost): {
	position: BabylonVector3;
	target: BabylonVector3;
	fov: number;
} {
	const B = requireBabylon();
	const orbit = host.orbitCamera!;
	orbit.target = B.Vector3.Zero();
	orbit.radius = Math.max(1120, orbit.radius || 1120);
	orbit.beta = clamp(orbit.beta || Math.PI * 0.42, 0.18, Math.PI * 0.82);
	return {
		position: host.cameraPosition(orbit),
		target: orbit.target.clone(),
		fov: orbit.fov || 0.8,
	};
}

export function completeViewModeImpl(host: RendererHost, nextMode: PlanetariumViewMode, nextCamera: BabylonCamera): void {
	const B = requireBabylon();
	if (host.camera?.detachControl) {
		host.camera.detachControl(host.canvas);
	}
	if (host.camera) {
		host.camera.lockedTarget = null;
	}
	host.viewTransition = null;
	host.viewMode = nextMode;
	host.camera = nextCamera;
	if (host._followMesh && host.camera) {
		host.camera.lockedTarget = host._followMesh;
	}
	if (host.scene) {
		host.scene.activeCamera = nextCamera;
	}
	if (nextMode === "ground" && host.groundCamera) {
		host.groundCamera.position = new B.Vector3(0, OBSERVER_EYE_HEIGHT, 0);
		host.groundCamera.setTarget(new B.Vector3(0, 110, 760));
		host.groundCamera.fov = 1.08;
	}
	host.setGroundElementsEnabled(nextMode === "ground");
	host.updateSky(host.lastData || {});
	nextCamera.attachControl?.(host.canvas, true);
	host.applyLabelVisibility();
	host.applyModeBoundVisibility();
	host.updateMilkyWayGlowState();
}

export function animateViewTransitionImpl(
	host: RendererHost,
	nextMode: PlanetariumViewMode,
	nextCamera: BabylonCamera,
): void {
	if (!host.transitionCamera || !host.scene) {
		host.completeViewMode(nextMode, nextCamera);
		return;
	}
	const B = requireBabylon();
	if (host.viewTransition?.cancel) {
		host.viewTransition.cancel();
	}
	const startCamera = host.camera || host.scene.activeCamera || nextCamera;
	const oldMode = host.viewMode;
	startCamera?.detachControl?.(host.canvas);
	const startPosition = host.cameraPosition(startCamera);
	const startTarget = host.cameraTarget(startCamera);
	const startFov = startCamera && startCamera.fov ? startCamera.fov : 0.92;
	const destination = nextMode === "ground"
		? {
				position: new B.Vector3(0, OBSERVER_EYE_HEIGHT, 0),
				target: new B.Vector3(0, 110, 760),
				fov: 1.08,
			}
		: host.prepareOrbitDestination();
	const transition = {
		cancelled: false,
		cancel() {
			this.cancelled = true;
		},
	};
	host.viewTransition = transition;
	host.viewMode = nextMode;
	host.camera = host.transitionCamera;
	host.scene.activeCamera = host.transitionCamera;
	host.updateSky(host.lastData || {});
	host.setGroundElementsEnabled(nextMode === "ground" || oldMode === "ground");
	host.setFreeCameraView(host.transitionCamera, startPosition, startTarget, startFov);
	const duration = 1450;
	const started = nowMs();
	const tick = () => {
		if (transition.cancelled || host.disposed || !host.scene || !host.transitionCamera) {
			return;
		}
		const t = easeInOutCubic((nowMs() - started) / duration);
		const position = B.Vector3.Lerp(startPosition, destination.position, t);
		const target = B.Vector3.Lerp(startTarget, destination.target, t);
		const fov = lerpNumber(startFov, destination.fov, t);
		host.setFreeCameraView(host.transitionCamera, position, target, fov);
		if (nextMode === "orbit" && t > 0.72) {
			host.setGroundElementsEnabled(false);
		}
		if (t < 1) {
			requestAnimationFrame(tick);
			return;
		}
		host.completeViewMode(nextMode, nextCamera);
	};
	requestAnimationFrame(tick);
}

export function setViewModeImpl(host: RendererHost, mode: PlanetariumViewMode, animate = true): void {
	const nextMode: PlanetariumViewMode = mode === "orbit" ? "orbit" : "ground";
	const nextCamera = nextMode === "orbit" ? host.orbitCamera : host.groundCamera;
	if (!nextCamera) {
		return;
	}
	if (host.camera && host.viewMode === nextMode && host.camera !== host.transitionCamera) {
		host.setGroundElementsEnabled(nextMode === "ground");
		if (host.scene && host.scene.activeCamera !== host.camera) {
			host.scene.activeCamera = host.camera;
		}
		host.camera.attachControl?.(host.canvas, true);
		return;
	}
	if (animate && host.camera && host.scene && host.scene.activeCamera) {
		host.animateViewTransition(nextMode, nextCamera);
		return;
	}
	if (host.viewTransition?.cancel) {
		host.viewTransition.cancel();
	}
	host.viewTransition = null;
	host.camera?.detachControl?.(host.canvas);
	host.viewMode = nextMode;
	host.camera = nextCamera;
	if (host.scene) {
		host.scene.activeCamera = nextCamera;
	}
	nextCamera.attachControl?.(host.canvas, true);
	if (nextMode === "ground" && host.groundCamera) {
		const B = requireBabylon();
		host.groundCamera.position = new B.Vector3(0, OBSERVER_EYE_HEIGHT, 0);
		host.groundCamera.setTarget(new B.Vector3(0, 110, 760));
		host.groundCamera.fov = 1.08;
	}
	host.setGroundElementsEnabled(nextMode === "ground");
	if (host.lastData) {
		host.updateSky(host.lastData);
	}
	host.applyLabelVisibility();
	host.applyModeBoundVisibility();
	host.updateMilkyWayGlowState();
}
