// Babylon Engine/Scene initialization, pointer/wheel bindings, sky & Milky Way
// shells, theme observer, and full resource disposal.

import { pointerLocalRatio } from "../planetariumHelpers";
import {
	GROUND_MAX_FOV,
	GROUND_MIN_FOV,
	LINE_RADIUS,
	OBSERVER_EYE_HEIGHT,
	ORBIT_MAX_RADIUS,
	ORBIT_MIN_RADIUS,
	SKY_RADIUS,
} from "../planetariumConstants";
import { clamp } from "../planetariumMath";
import { paintMilkyWaySurface, paintSkySurface } from "../planetariumTextures";
import { requireBabylon } from "../babylonTypes";
import type { RendererHost } from "./rendererContext";

export function patchPointerDomain(host: RendererHost, canvas: HTMLCanvasElement): void {
	host._pointerDomainPatched = false;
	try {
		const im = host.scene?._inputManager;
		if (im && typeof im._updatePointerPosition === "function") {
			const origUpdate = im._updatePointerPosition.bind(im);
			im._updatePointerPosition = (evt: PointerEvent) => {
				origUpdate(evt);
				const k = pointerLocalRatio(canvas);
				if (k.kx !== 1 || k.ky !== 1) {
					im._pointerX *= k.kx;
					im._pointerY *= k.ky;
					im._unTranslatedPointerX = im._pointerX;
					im._unTranslatedPointerY = im._pointerY;
				}
			};
			host._pointerDomainPatched = true;
		}
	} catch {
		host._pointerDomainPatched = false;
	}
}

export function initRendererScene(host: RendererHost): void {
	const B = requireBabylon();
	const scene = host.scene!;
	const CameraCtor = B.UniversalCamera || B.FreeCamera;

	host.groundCamera = new CameraCtor("planetarium-ground-camera", new B.Vector3(0, OBSERVER_EYE_HEIGHT, 0), scene);
	host.groundCamera.minZ = 0.5;
	host.groundCamera.maxZ = SKY_RADIUS * 3;
	host.groundCamera.fov = 1.08;
	host.groundCamera.inertia = 0.45;
	host.groundCamera.angularSensibility = 1600;
	host.groundCamera.speed = 0;
	host.groundCamera.setTarget(new B.Vector3(0, 110, 760));
	if (host.groundCamera.inputs?.removeByType) {
		host.groundCamera.inputs.removeByType("FreeCameraKeyboardMoveInput");
		host.groundCamera.inputs.removeByType("FreeCameraGamepadInput");
		host.groundCamera.inputs.removeByType("FreeCameraMouseInput");
		host.groundCamera.inputs.removeByType("FreeCameraTouchInput");
	}

	host.transitionCamera = new CameraCtor("planetarium-transition-camera", new B.Vector3(0, OBSERVER_EYE_HEIGHT, 0), scene);
	host.transitionCamera.minZ = 0.5;
	host.transitionCamera.maxZ = SKY_RADIUS * 4;
	host.transitionCamera.fov = host.groundCamera.fov;
	host.transitionCamera.speed = 0;
	if (host.transitionCamera.inputs?.removeByType) {
		host.transitionCamera.inputs.removeByType("FreeCameraKeyboardMoveInput");
		host.transitionCamera.inputs.removeByType("FreeCameraGamepadInput");
		host.transitionCamera.inputs.removeByType("FreeCameraMouseInput");
		host.transitionCamera.inputs.removeByType("FreeCameraTouchInput");
	}

	host.orbitCamera = new B.ArcRotateCamera(
		"planetarium-orbit-camera",
		Math.PI * 1.25,
		Math.PI * 0.42,
		1120,
		B.Vector3.Zero(),
		scene,
	);
	host.orbitCamera.lowerRadiusLimit = ORBIT_MIN_RADIUS;
	host.orbitCamera.upperRadiusLimit = ORBIT_MAX_RADIUS;
	host.orbitCamera.wheelPrecision = 32;
	host.orbitCamera.panningSensibility = 0;
	host.orbitCamera.inputs?.clear?.();

	host.wheelHandler = (evt: WheelEvent) => {
		if (!host.camera) return;
		evt.preventDefault();
		host._cancelFlyTo();
		host.markCameraSettle();
		if (host.viewMode === "orbit") {
			host.camera.radius = clamp((host.camera.radius ?? 1120) + (evt.deltaY > 0 ? 64 : -64), ORBIT_MIN_RADIUS, ORBIT_MAX_RADIUS);
			host._emitTelemetryIfNeeded(true);
			return;
		}
		host.camera.fov = clamp(host.camera.fov + (evt.deltaY > 0 ? 0.075 : -0.075), GROUND_MIN_FOV, GROUND_MAX_FOV);
		host._emitTelemetryIfNeeded(true);
	};
	host.canvas.addEventListener("wheel", host.wheelHandler, { passive: false });

	host.pointerDrag = null;
	host.pointerDownHandler = (evt: PointerEvent) => {
		if (!host.camera || host.viewTransition || evt.button !== 0) return;
		host._cancelFlyTo();
		host.onInteraction?.();
		host.markCameraSettle();
		host.pointerDrag = { id: evt.pointerId, x: evt.clientX, y: evt.clientY };
		if (host._followMesh || host._followStar) {
			host._followMesh = null;
			host._followStar = null;
			host.camera.lockedTarget = null;
			host.onTrackingChange?.(false);
		}
		if (host.canvas.setPointerCapture) {
			try {
				host.canvas.setPointerCapture(evt.pointerId);
			} catch {
				// Pointer capture failure degrades gracefully to regular pointer drag.
			}
		}
	};
	host.pointerMoveHandler = (evt: PointerEvent) => {
		if (!host.pointerDrag || host.pointerDrag.id !== evt.pointerId || !host.camera || host.viewTransition) return;
		const dx = evt.clientX - host.pointerDrag.x;
		const dy = evt.clientY - host.pointerDrag.y;
		host.pointerDrag.x = evt.clientX;
		host.pointerDrag.y = evt.clientY;
		if ((dx !== 0 || dy !== 0) && (host._followMesh || host._followStar)) {
			host._followMesh = null;
			host._followStar = null;
			host.camera.lockedTarget = null;
			host.onTrackingChange?.(false);
		}
		evt.preventDefault();
		host.markCameraSettle();
		host.onInteraction?.();
		if (host.viewMode === "orbit" && host.orbitCamera) {
			host.orbitCamera.alpha -= dx * 0.006;
			host.orbitCamera.beta = clamp(host.orbitCamera.beta - dy * 0.0045, 0.04, Math.PI - 0.04);
			return;
		}
		if (host.groundCamera) {
			host.groundCamera.rotation.y += dx * 0.0042;
			host.groundCamera.rotation.x = clamp(host.groundCamera.rotation.x + dy * 0.0036, -Math.PI * 0.49, Math.PI * 0.49);
		}
	};
	host.pointerUpHandler = (evt: PointerEvent) => {
		if (host.pointerDrag && host.pointerDrag.id === evt.pointerId) {
			host.pointerDrag = null;
			if (host.canvas.releasePointerCapture) {
				try {
					host.canvas.releasePointerCapture(evt.pointerId);
				} catch {
					// Pointer capture may already be released by the browser.
				}
			}
		}
	};
	host.canvas.addEventListener("pointerdown", host.pointerDownHandler);
	host.canvas.addEventListener("pointermove", host.pointerMoveHandler, { passive: false });
	host.canvas.addEventListener("pointerup", host.pointerUpHandler);
	host.canvas.addEventListener("pointercancel", host.pointerUpHandler);

	const light = new B.HemisphericLight("planetarium-light", new B.Vector3(0, 1, 0), scene);
	light.intensity = 0.38;

	const sky = B.MeshBuilder.CreateSphere("sky-shell", { diameter: SKY_RADIUS * 2, segments: 96, sideOrientation: B.Mesh.BACKSIDE }, scene);
	sky.isPickable = false;
	sky.alwaysSelectAsActiveMesh = true;
	sky.infiniteDistance = true;
	const skyTexture = new B.DynamicTexture("planetarium-sky-gradient-texture", { width: 1024, height: 512 }, scene, true);
	skyTexture.hasAlpha = false;
	host.skyTexture = skyTexture;
	paintSkySurface(skyTexture.getContext(), 1024, 512, {
		zenith: [0.004, 0.007, 0.022],
		sky: [0.018, 0.04, 0.11],
		horizon: [0.04, 0.08, 0.18],
		glow: [0.04, 0.11, 0.22],
		skyGlowAlpha: 0.08,
	});
	skyTexture.update(false);
	const skyMat = new B.StandardMaterial("sky-material", scene);
	skyMat.disableLighting = true;
	skyMat.disableDepthWrite = true;
	skyMat.backFaceCulling = false;
	skyMat.diffuseTexture = skyTexture;
	skyMat.emissiveTexture = skyTexture;
	skyMat.diffuseColor = B.Color3.White();
	skyMat.emissiveColor = B.Color3.White();
	skyMat.alpha = 1;
	sky.material = skyMat;
	host.skyMat = skyMat;

	// Babylon 的圆环默认平躺于 XZ 平面（正好贴着地平），切勿绕 X 轴旋转。
	const horizonGlow = B.MeshBuilder.CreateTorus('horizon-glow', { diameter: LINE_RADIUS * 2, thickness: 10, tessellation: 192 }, scene);
	horizonGlow.isPickable = false;
	horizonGlow.material = host.material('horizon-glow-material', new B.Color3(0.08, 0.22, 0.38), 0.18);
	host.horizonGlow = horizonGlow;

	const groundOccluder = B.MeshBuilder.CreateGround("ground-horizon-occluder", {
		width: SKY_RADIUS * 4.8,
		height: SKY_RADIUS * 4.8,
		subdivisions: 1,
	}, scene);
	groundOccluder.position.y = -0.8;
	groundOccluder.isPickable = false;
	groundOccluder.alwaysSelectAsActiveMesh = true;
	const groundMat = host.createGroundMaterial();
	groundOccluder.material = groundMat;
	host.groundMat = groundMat;
	host.groundOccluder = groundOccluder;
	host.horizonPanorama = host.createHorizonPanorama();
	host.horizonMist = host.createHorizonMist();
	host.landscapeMeshes = [];

	host.setViewMode("ground", false);
	host.glow = null;
	host.sky = sky;

	const mwDome = B.MeshBuilder.CreateSphere(
		"milkyway-glow-dome",
		{ diameter: (SKY_RADIUS - 140) * 2, segments: 48, sideOrientation: B.Mesh.BACKSIDE },
		scene,
	);
	mwDome.isPickable = false;
	mwDome.alwaysSelectAsActiveMesh = true;
	mwDome.infiniteDistance = true;
	mwDome.renderingGroupId = 0;
	const mwTex = new B.DynamicTexture("milkyway-glow-texture", { width: 1024, height: 512 }, scene, true);
	mwTex.hasAlpha = true;
	paintMilkyWaySurface(mwTex.getContext(), 1024, 512);
	mwTex.update(true);
	mwTex.updateSamplingMode?.(B.Texture.TRILINEAR_SAMPLINGMODE);
	const mwMat = new B.StandardMaterial("milkyway-glow-material", scene);
	mwMat.disableLighting = true;
	mwMat.disableDepthWrite = true;
	mwMat.backFaceCulling = false;
	mwMat.diffuseTexture = mwTex;
	mwMat.emissiveTexture = mwTex;
	mwMat.opacityTexture = mwTex;
	mwMat.useAlphaFromDiffuseTexture = true;
	mwMat.diffuseColor = B.Color3.White();
	mwMat.emissiveColor = B.Color3.White();
	mwMat.alphaMode = B.Engine.ALPHA_COMBINE;
	mwMat.alpha = 0.45;
	mwDome.material = mwMat;
	host.milkyWayDome = mwDome;
	host.milkyWayDomeTexture = mwTex;
	host.milkyWayDomeMat = mwMat;

	if (typeof MutationObserver !== "undefined" && typeof document !== "undefined" && document.documentElement) {
		host._themeObserver = new MutationObserver(() => {
			host._skyPaintSig = null;
			host.updateSky(host.lastData || {});
			host.updateMilkyWayGlowState();
			host.requestRender();
		});
		host._themeObserver.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
	}

	host._followerMesh = new B.Mesh("planetarium-star-follower", scene);
	host._followerMesh.isVisible = false;
	host._followerMesh.isPickable = false;
	host._followStar = null;

	scene.onPointerObservable.add((pointerInfo) => {
		const ptype = pointerInfo.type;
		const hit = pointerInfo.pickInfo?.pickedMesh ?? null;
		const hitBody = hit?.metadata?.body ?? null;
		if (host.measureMode) {
			if (ptype === B.PointerEventTypes.POINTERTAP) {
				host.handleMeasureTap(hit, hitBody);
			}
			return;
		}
		if (ptype === B.PointerEventTypes.POINTERPICK) {
			if (hitBody && host.onPick) {
				host.setSelectionHighlight(hit, hitBody);
				host.onPick(hitBody);
			}
			return;
		}
		if (ptype === B.PointerEventTypes.POINTERTAP) {
			if (hitBody) return;
			const star = host.pickNearestStar();
			if (!star) {
				host.setSelectionHighlight(null, null);
				host.emitSkyReadout();
			}
		}
	});

	host._startRenderLoop();
	host.resizeHandler = () => {
		if (host.engine) {
			const dpr = typeof window !== "undefined" && window.devicePixelRatio ? window.devicePixelRatio : 1;
			host.engine.setHardwareScalingLevel(1 / Math.max(1, dpr));
			host.engine.resize();
		}
	};
	window.addEventListener("resize", host.resizeHandler);
}

export function disposeRendererScene(host: RendererHost): void {
	host.disposed = true;
	host._loopRunning = false;
	host._cancelFlyTo();
	if (host._themeObserver) {
		host._themeObserver.disconnect();
		host._themeObserver = null;
	}
	if (host.resizeHandler) {
		window.removeEventListener("resize", host.resizeHandler);
	}
	if (host.wheelHandler) {
		host.canvas.removeEventListener("wheel", host.wheelHandler);
	}
	if (host.pointerDownHandler && host.pointerMoveHandler && host.pointerUpHandler) {
		host.canvas.removeEventListener("pointerdown", host.pointerDownHandler);
		host.canvas.removeEventListener("pointermove", host.pointerMoveHandler);
		host.canvas.removeEventListener("pointerup", host.pointerUpHandler);
		host.canvas.removeEventListener("pointercancel", host.pointerUpHandler);
	}
	if (host._selectionReticle) {
		host._selectionReticle.dispose(false, true);
		host._selectionReticle = null;
	}
	if (host._locateRing) {
		try { host._locateRing.dispose(); } catch { /* ignore */ }
		host._locateRing = null;
	}
	host.clearMeasureMeshes();
	host.clearData();
	host.sky?.dispose(false, true);
	if (host.skyTexture) {
		host.skyTexture.dispose();
		host.skyTexture = null;
	}
	if (host.milkyWayDome) {
		host.milkyWayDome.dispose(false, true);
		host.milkyWayDome = null;
	}
	if (host.milkyWayDomeTexture) {
		host.milkyWayDomeTexture.dispose();
		host.milkyWayDomeTexture = null;
	}
	host.horizonGlow?.dispose(false, true);
	host.groundOccluder?.dispose(false, true);
	host.horizonPanorama?.dispose(false, true);
	host.nadirCap = null;
	host.horizonMist?.dispose(false, true);
	if (host.horizonMistTexture) {
		host.horizonMistTexture.dispose();
		host.horizonMistTexture = null;
	}
	(host.landscapeMeshes || []).forEach((mesh) => mesh.dispose(false, true));
	host.glow?.dispose();
	if (host.scene) {
		host.scene.dispose();
		host.scene = null;
	}
	if (host.engine) {
		host.engine.stopRenderLoop();
		host.engine.dispose();
		host.engine = null;
	}
}
