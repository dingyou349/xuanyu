// Strict TypeScript PlanetariumRenderer facade delegating subsystems to ./renderer/*.ts.

import type { DateTime } from "./dateTime";
import { planetariumMetricsThrottleEnabled, planetariumOnDemandRenderEnabled } from "./planetariumHelpers";
import { DEFAULT_LAYERS, LINE_RADIUS, STAR_MAG_LIMIT_MAX } from "./planetariumConstants";
import type { StarSearchIndex } from "./planetariumStarSearch";
import {
	requireBabylon,
	type BabylonArcRotateCamera,
	type BabylonCamera,
	type BabylonColor3,
	type BabylonDynamicTexture,
	type BabylonEngine,
	type BabylonFreeCamera,
	type BabylonMesh,
	type BabylonPointsCloudSystem,
	type BabylonScene,
	type BabylonStandardMaterial,
	type BabylonTexture,
	type BabylonTransformNode,
	type BabylonVector3,
} from "./babylonTypes";
import type {
	CelestialItem,
	FollowerMeshEntry,
	HouseOverlayItem,
	MeasureInfo,
	MoonPhaseInfo,
	ObserverDataInfo,
	PlanetariumFields,
	PlanetariumLayerKey,
	PlanetariumLayersMap,
	PlanetariumOverlays,
	PlanetariumSceneData,
	PlanetariumTelemetry,
	PlanetariumViewMode,
	ProjectableLineEntry,
	ProjectableMeshEntry,
	SkyCoordPoint,
	SkyPaletteConfig,
	SkyReadoutInfo,
	ZodiacOverlayItem,
} from "./planetariumTypes";
import {
	asterismColor,
	createLineMesh,
	createShortRadialLineMesh,
	createTextPlaneMesh,
	toSkyVector,
	toSkyVectorInto,
	type CameraFlyOptions,
	type CircleScaleConfig,
	type CoordinateGridConfig,
	type FlyAnimationHandle,
	type FollowStarTarget,
	type GridLabelsConfig,
	type MeasureFirstPoint,
	type PointerDragState,
	type PoleConfig,
	type RendererHost,
	type RendererMetrics,
	type SelectedTargetState,
	type ViewTransitionHandle,
} from "./renderer/rendererContext";
import * as sceneSetup from "./renderer/sceneSetup";
import * as groundAndSky from "./renderer/groundAndSky";
import * as viewModeCamera from "./renderer/viewModeCamera";
import * as cameraFly from "./renderer/cameraFlyAndReticle";
import * as bodiesAndStars from "./renderer/bodiesAndStars";
import * as coordinateGrids from "./renderer/coordinateGrids";
import * as skyTradition from "./renderer/skyTraditionLayers";
import * as su28Off from "./renderer/su28AndOffLayers";
import * as projectionSync from "./renderer/projectionAndSync";
import * as pickingMeasure from "./renderer/pickingAndMeasure";
import * as visibilityLoop from "./renderer/visibilityAndLoop";

class PlanetariumRenderer implements RendererHost {
	canvas: HTMLCanvasElement;
	onPick?: (item: CelestialItem) => void;
	onMetrics?: (metrics: RendererMetrics) => void;
	onInteraction?: () => void;
	onMeasure: ((info: MeasureInfo | null) => void) | null = null;
	onSkyReadout: ((readout: SkyReadoutInfo) => void) | null = null;
	onTelemetry: ((telemetry: PlanetariumTelemetry) => void) | null = null;
	onTrackingChange: ((locked: boolean) => void) | null = null;

	_loopRunning = false;
	_onDemand: boolean;
	_metricsThrottle: boolean;
	_playing = false;
	_renderRequested = false;
	_settleUntil = 0;
	_lastIdleRender = 0;
	_lastMetricEmit = 0;
	_boundRenderTick: (() => void) | null = null;
	_pointerDomainPatched = false;
	_htmlLabelsActive = true;
	_flyAnim: FlyAnimationHandle | null = null;
	_selectedTarget: SelectedTargetState | null = null;
	_selectionReticle: BabylonTransformNode | null = null;
	_locateRing: BabylonMesh | null = null;
	_lastTelemetryAt = 0;
	_themeObserver: MutationObserver | null = null;
	_skyPaintSig: string | null = null;
	_lastSyncedSkyMode: string | null = null;
	_followerMesh: BabylonMesh | null = null;
	_followMesh: BabylonMesh | null = null;
	_followStar: FollowStarTarget | null = null;
	_horizonTopAlt = 42;
	_horizonBottomAlt = -72;
	_calibJd: number | null = null;
	_analemmaJd = -1e9;
	_lastProjectedTime: DateTime | null = null;
	_lastProjectedFields: PlanetariumFields | null | undefined = null;
	_precessionMatrix: number[] | null = null;
	_precessionMatrixJd = Number.NaN;
	_eqScratch: { ra: number; decl: number } | null = null;
	_off: Partial<Record<PlanetariumLayerKey, boolean>> = {};
	_asterismsBuilt = false;
	_gridLodFactor: number | undefined = undefined;
	_readoutJd: number | null = null;
	_readoutObserver: { lat: number; lon: number; jd?: number } | null = null;

	engine: BabylonEngine | null;
	scene: BabylonScene | null;
	camera: BabylonCamera | null = null;
	groundCamera: BabylonFreeCamera | null = null;
	transitionCamera: BabylonFreeCamera | null = null;
	orbitCamera: BabylonArcRotateCamera | null = null;
	viewTransition: ViewTransitionHandle | null = null;
	pointerDrag: PointerDragState | null = null;
	wheelHandler: ((evt: WheelEvent) => void) | null = null;
	pointerDownHandler: ((evt: PointerEvent) => void) | null = null;
	pointerMoveHandler: ((evt: PointerEvent) => void) | null = null;
	pointerUpHandler: ((evt: PointerEvent) => void) | null = null;
	resizeHandler: (() => void) | null = null;

	sky: BabylonMesh | null = null;
	skyTexture: BabylonDynamicTexture | null = null;
	skyMat: BabylonStandardMaterial | null = null;
	horizonGlow: BabylonMesh | null = null;
	groundOccluder: BabylonMesh | null = null;
	groundMat: BabylonStandardMaterial | null = null;
	horizonPanorama: BabylonMesh | null = null;
	nadirCap: BabylonMesh | null = null;
	horizonMist: BabylonMesh | null = null;
	horizonMistTexture: BabylonDynamicTexture | null = null;
	landscapeMeshes: BabylonMesh[] = [];
	glow: { dispose(): void } | null = null;
	milkyWayDome: BabylonMesh | null = null;
	milkyWayDomeTexture: BabylonDynamicTexture | null = null;
	milkyWayDomeMat: BabylonStandardMaterial | null = null;

	groups: BabylonTransformNode[] = [];
	pickMeshes: BabylonMesh[] = [];
	bodyMeshes: Record<string, BabylonMesh> = {};
	projectableMeshes: ProjectableMeshEntry[] = [];
	projectableLines: ProjectableLineEntry[] = [];
	followMeshes: FollowerMeshEntry[] = [];

	starPcs: BabylonPointsCloudSystem | null = null;
	starMesh: BabylonMesh | null = null;
	starCount = 0;
	starCatalog: CelestialItem[] = [];
	starFullCatalog: CelestialItem[] | null = null;
	starBuiltMagLimit = 0;
	starIndex: StarSearchIndex | null = null;
	starBuildPending = false;
	currentMoonPhase: MoonPhaseInfo | null = null;
	lastData: PlanetariumSceneData | null = null;
	disposed = false;
	viewMode: PlanetariumViewMode = "ground";
	layers: PlanetariumLayersMap = { ...DEFAULT_LAYERS };
	magLimit = STAR_MAG_LIMIT_MAX;
	measureMode = false;
	measureFirst: MeasureFirstPoint | null = null;
	measureMeshes: BabylonMesh[] = [];

	applyPlanetTrails?: (data: PlanetariumSceneData) => number;
	applyStarCatalog?: (data: PlanetariumSceneData) => number;

	constructor(
		canvas: HTMLCanvasElement,
		onPick?: (item: CelestialItem) => void,
		onMetrics?: (metrics: RendererMetrics) => void,
		onInteraction?: () => void,
	) {
		const B = requireBabylon();
		this.canvas = canvas;
		this.onPick = onPick;
		this.onMetrics = onMetrics;
		this.onInteraction = onInteraction;
		this._onDemand = planetariumOnDemandRenderEnabled();
		this._metricsThrottle = planetariumMetricsThrottleEnabled();
		this.engine = new B.Engine(canvas, true, {
			preserveDrawingBuffer: false,
			stencil: false,
			antialias: true,
			powerPreference: "high-performance",
			adaptToDeviceRatio: true,
		});
		this.scene = new B.Scene(this.engine);
		sceneSetup.patchPointerDomain(this, canvas);
		this.scene.clearColor = new B.Color4(0.008, 0.012, 0.026, 1);
		this.scene.ambientColor = new B.Color3(0.12, 0.16, 0.3);
		this.initScene();
	}

	isPaperTheme(): boolean {
		return typeof document !== "undefined" && document.documentElement?.getAttribute("data-theme") === "paper";
	}
	prefersReducedMotion(): boolean {
		return typeof window !== "undefined" && typeof window.matchMedia === "function" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
	}
	initScene(): void { sceneSetup.initRendererScene(this); }
	setLayers(layers?: Partial<PlanetariumLayersMap>): void { this.layers = { ...this.layers, ...(layers || {}) }; this.applyLayerVisibility(); }
	refractionActive(): boolean { return this.viewMode === "ground" && Boolean(this.layers && this.layers.atmosphere); }
	showBelowHorizon(): boolean { return this.viewMode === "ground" && !(this.layers && this.layers.ground); }
	magVisible(mag: number | string | null | undefined): boolean { return this.magLimit >= STAR_MAG_LIMIT_MAX ? true : Number(mag) <= this.magLimit; }
	setMagLimit(magLimit: number | string): void { bodiesAndStars.setMagLimitImpl(this, magLimit); }

	setGroundElementsEnabled(enabled: boolean): void { groundAndSky.setGroundElementsEnabledImpl(this, enabled); }
	refreshGroundLayer(): void { groundAndSky.refreshGroundLayerImpl(this); }
	refreshSky(): void { this.updateSky(this.lastData || {}); }
	updateGroundScenePosition(): void { groundAndSky.updateGroundScenePositionImpl(this); }

	cameraPosition(camera: BabylonCamera | null): BabylonVector3 { return viewModeCamera.cameraPositionImpl(camera); }
	cameraTarget(camera: BabylonCamera | null, fallbackDistance = LINE_RADIUS): BabylonVector3 { return viewModeCamera.cameraTargetImpl(camera, fallbackDistance); }
	setFreeCameraView(camera: BabylonFreeCamera, position: BabylonVector3, target: BabylonVector3, fov: number): void { viewModeCamera.setFreeCameraViewImpl(camera, position, target, fov); }
	prepareOrbitDestination(): { position: BabylonVector3; target: BabylonVector3; fov: number } { return viewModeCamera.prepareOrbitDestinationImpl(this); }
	completeViewMode(nextMode: PlanetariumViewMode, nextCamera: BabylonCamera): void { viewModeCamera.completeViewModeImpl(this, nextMode, nextCamera); }
	animateViewTransition(nextMode: PlanetariumViewMode, nextCamera: BabylonCamera): void { viewModeCamera.animateViewTransitionImpl(this, nextMode, nextCamera); }
	setViewMode(mode: PlanetariumViewMode, animate = true): void { viewModeCamera.setViewModeImpl(this, mode, animate); }

	clearData(): void { projectionSync.clearDataImpl(this); }
	makeGroup(name: string): BabylonTransformNode {
		const B = requireBabylon();
		const group = new B.TransformNode(name, this.scene!);
		this.groups.push(group);
		return group;
	}
	material(name: string, color: BabylonColor3, alpha = 1): BabylonStandardMaterial {
		const B = requireBabylon();
		const mat = new B.StandardMaterial(name, this.scene!);
		mat.disableLighting = true;
		mat.emissiveColor = color;
		mat.diffuseColor = color;
		mat.alpha = alpha;
		return mat;
	}

	createGroundMaterial(): BabylonStandardMaterial { return groundAndSky.createGroundMaterialImpl(this); }
	createHorizonPanorama(): BabylonMesh { return groundAndSky.createHorizonPanoramaImpl(this); }
	createNadirCap(parent: BabylonMesh, radius: number): BabylonMesh { return groundAndSky.createNadirCapImpl(this, parent, radius); }
	shareNadirTexture(mat: BabylonStandardMaterial | null | undefined, tex: BabylonTexture | null | undefined): void { groundAndSky.shareNadirTextureImpl(mat, tex); }
	applyHorizonTexture(mat?: BabylonStandardMaterial | null): void { groundAndSky.applyHorizonTextureImpl(this, mat); }
	createHorizonMist(): BabylonMesh { return groundAndSky.createHorizonMistImpl(this); }
	createTerrainBand(name: string, radius: number, bottomAlt: number, topBaseAlt: number, amplitude: number, color: BabylonColor3): BabylonMesh {
		return groundAndSky.createTerrainBandImpl(this, name, radius, bottomAlt, topBaseAlt, amplitude, color);
	}
	createHorizonLandscape(): BabylonMesh[] { return groundAndSky.createHorizonLandscapeImpl(this); }

	createSurfaceTexture(id: string, phase: MoonPhaseInfo | null): BabylonDynamicTexture { return bodiesAndStars.createSurfaceTextureImpl(this, id, phase); }
	configureSurfaceSampling(texture: BabylonDynamicTexture, wrapV: boolean): BabylonDynamicTexture { return bodiesAndStars.configureSurfaceSamplingImpl(texture, wrapV); }
	createBodyMaterial(body: CelestialItem): BabylonStandardMaterial { return bodiesAndStars.createBodyMaterialImpl(this, body); }
	createBodyHalo(mesh: BabylonMesh, body: CelestialItem, group: BabylonTransformNode): void { bodiesAndStars.createBodyHaloImpl(this, mesh, body, group); }
	createSaturnRing(mesh: BabylonMesh, group: BabylonTransformNode): void { bodiesAndStars.createSaturnRingImpl(this, mesh, group); }
	createMoonPhaseDisc(body: CelestialItem, mesh: BabylonMesh, group: BabylonTransformNode): void { bodiesAndStars.createMoonPhaseDiscImpl(this, body, mesh, group); }
	createEarthAnchor(group: BabylonTransformNode): void { bodiesAndStars.createEarthAnchorImpl(this, group); }

	updateData(data: PlanetariumSceneData | null | undefined, layers?: Partial<PlanetariumLayersMap>): number | undefined { return projectionSync.updateDataImpl(this, data, layers); }
	_buildOffLayers(skipApply: boolean): boolean { return su28Off.buildOffLayersImpl(this, skipApply); }
	applyPlaybackCalibration(data: PlanetariumSceneData | null | undefined, time: DateTime | null | undefined, fields?: PlanetariumFields | null, skipReproject?: boolean, displayTime?: DateTime | null): number {
		return projectionSync.applyPlaybackCalibrationImpl(this, data, time, fields, skipReproject, displayTime);
	}
	updateProjectedTime(time: DateTime | null | undefined, fields?: PlanetariumFields | null, applyRefractionOverride?: boolean): number {
		return projectionSync.updateProjectedTimeImpl(this, time, fields, applyRefractionOverride);
	}
	clearDynamicData(preserveStars = false): void { projectionSync.clearDynamicDataImpl(this, preserveStars); }

	registerProjectableMesh(mesh: BabylonMesh, source: CelestialItem, radius: number, options: Partial<ProjectableMeshEntry> | null = null): void {
		if (mesh && source) this.projectableMeshes.push({ mesh, source, radius, ...(options || {}) });
	}
	registerProjectableLine(mesh: BabylonMesh, sources: SkyCoordPoint[], radius: number, innerRadius?: number, options: Partial<ProjectableLineEntry> | null = null): void {
		if (mesh && sources && sources.length) this.projectableLines.push({ mesh, sources, radius, innerRadius, ...(options || {}) });
	}
	registerFollowerMesh(mesh: BabylonMesh, targetId: string, offsetFactory?: (target: BabylonMesh) => BabylonVector3): void {
		if (mesh && targetId) this.followMeshes.push({ mesh, targetId, offsetFactory });
	}
	updateFollowers(): void { projectionSync.updateFollowersImpl(this); }

	updateSkyTexture(p: SkyPaletteConfig): void { groundAndSky.updateSkyTextureImpl(this, p); }
	skyModeFromSunAlt(alt: number | null | undefined): string | null { return groundAndSky.skyModeFromSunAltImpl(alt); }
	updateMilkyWayOrientation(jd: number, observer: { lat: number; lon: number }, applyRefraction: boolean): void { groundAndSky.updateMilkyWayOrientationImpl(this, jd, observer, applyRefraction); }
	updateMilkyWayGlowState(): void { groundAndSky.updateMilkyWayGlowStateImpl(this); }
	updateSky(data: PlanetariumSceneData): void { groundAndSky.updateSkyImpl(this, data); }
	createCardinals(): void { groundAndSky.createCardinalsImpl(this); }
	createTextPlane(text: string, size?: number, color?: string, bg?: string): BabylonMesh { return createTextPlaneMesh(this, text, size, color, bg); }
	updateStars(stars: CelestialItem[]): void { bodiesAndStars.updateStarsImpl(this, stars); }
	reprojectStarsToDisplayTime(): void { bodiesAndStars.reprojectStarsToDisplayTimeImpl(this); }
	updateBrightStars(stars: CelestialItem[]): void { bodiesAndStars.updateBrightStarsImpl(this, stars); }
	createLine(name: string, points: SkyCoordPoint[] | undefined, color: BabylonColor3, alpha: number, parent: BabylonTransformNode, radius?: number, projectable = false): BabylonMesh | null {
		return createLineMesh(this, name, points, color, alpha, parent, radius, projectable);
	}
	createShortRadialLine(name: string, item: SkyCoordPoint | null | undefined, color: BabylonColor3, alpha: number, parent: BabylonTransformNode, outerRadius: number, innerRadius: number, projectable = false): BabylonMesh | null {
		return createShortRadialLineMesh(this, name, item, color, alpha, parent, outerRadius, innerRadius, projectable);
	}

	createCoordinateGrid(cfg: CoordinateGridConfig): BabylonTransformNode { return coordinateGrids.createCoordinateGridImpl(this, cfg); }
	createCircleScale(cfg: CircleScaleConfig): BabylonTransformNode { return coordinateGrids.createCircleScaleImpl(this, cfg); }
	createGridLabels(cfg: GridLabelsConfig): void { coordinateGrids.createGridLabelsImpl(this, cfg); }
	createOverlayLines(overlays: PlanetariumOverlays, observer: ObserverDataInfo): void { coordinateGrids.createOverlayLinesImpl(this, overlays, observer); }
	createHouseLabels(houses: HouseOverlayItem[], observer: { lat: number; lon: number; jd?: number }, parent: BabylonTransformNode): void { coordinateGrids.createHouseLabelsImpl(this, houses, observer, parent); }
	createZodiacSectors(zodiacItems: ZodiacOverlayItem[], observer: { lat: number; lon: number; jd?: number }): void { coordinateGrids.createZodiacSectorsImpl(this, zodiacItems, observer); }
	createPole(cfg: PoleConfig): BabylonMesh { return coordinateGrids.createPoleImpl(this, cfg); }
	createPoles(observer: ObserverDataInfo): BabylonTransformNode { return coordinateGrids.createPolesImpl(this, observer); }
	createGalacticEquator(observer: ObserverDataInfo): BabylonTransformNode { return skyTradition.createGalacticEquatorImpl(this, observer); }
	createMilkyWay(observer: ObserverDataInfo): BabylonTransformNode { return skyTradition.createMilkyWayImpl(this, observer); }
	createEnclosures(observer: ObserverDataInfo): BabylonTransformNode { return skyTradition.createEnclosuresImpl(this, observer); }
	ensureChineseAsterismsBuilt(): void { skyTradition.ensureChineseAsterismsBuiltImpl(this); }
	createChineseAsterisms(observer: ObserverDataInfo): BabylonTransformNode { return skyTradition.createChineseAsterismsImpl(this, observer); }
	createPlanetTrails(data: PlanetariumSceneData): BabylonTransformNode { return skyTradition.createPlanetTrailsImpl(this, data); }
	createConstellationLines(observer: ObserverDataInfo): BabylonTransformNode { return skyTradition.createConstellationLinesImpl(this, observer); }
	createConstellationBounds(observer: ObserverDataInfo): BabylonTransformNode { return skyTradition.createConstellationBoundsImpl(this, observer); }
	createStarNames(stars: CelestialItem[], observer: ObserverDataInfo): BabylonTransformNode { return skyTradition.createStarNamesImpl(this, stars, observer); }
	createPrecessionCircle(observer: ObserverDataInfo): BabylonTransformNode { return skyTradition.createPrecessionCircleImpl(this, observer); }
	createAnalemma(observer: ObserverDataInfo, jdOverride?: number): BabylonTransformNode { return skyTradition.createAnalemmaImpl(this, observer, jdOverride); }
	rebuildAnalemma(jd: number, observer?: ObserverDataInfo): void { skyTradition.rebuildAnalemmaImpl(this, jd, observer); }
	createSu28Sectors(items: CelestialItem[], observer: ObserverDataInfo): void { su28Off.createSu28SectorsImpl(this, items, observer); }
	createSu28Grid(items: CelestialItem[], observer: ObserverDataInfo): BabylonTransformNode | null { return su28Off.createSu28GridImpl(this, items, observer); }
	createBodies(bodies: CelestialItem[]): void { bodiesAndStars.createBodiesImpl(this, bodies); }
	applyLabelVisibility(): void { visibilityLoop.applyLabelVisibilityImpl(this); }
	applyGridLod(): void { visibilityLoop.applyGridLodImpl(this); }
	_resetGridLod(): void { visibilityLoop.resetGridLodImpl(this); }
	applyModeBoundVisibility(): void { visibilityLoop.applyModeBoundVisibilityImpl(this); }
	createTraditionalLayer(kind: string, items: CelestialItem[], color: BabylonColor3, diameter?: number): void { su28Off.createTraditionalLayerImpl(this, kind, items, color, diameter); }

	pickXY(): { x: number; y: number } { return pickingMeasure.pickXYImpl(this); }
	pickNearestStar(): CelestialItem | null { return pickingMeasure.pickNearestStarImpl(this); }
	setMeasureMode(on: boolean): void { pickingMeasure.setMeasureModeImpl(this, on); }
	clearMeasureMeshes(): void { pickingMeasure.clearMeasureMeshesImpl(this); }
	measurePointFromTap(hitMesh: BabylonMesh | null | undefined, hitBody: CelestialItem | null) { return pickingMeasure.measurePointFromTapImpl(this, hitMesh, hitBody); }
	handleMeasureTap(hitMesh: BabylonMesh | null | undefined, hitBody: CelestialItem | null): void { pickingMeasure.handleMeasureTapImpl(this, hitMesh, hitBody); }
	drawMeasureMarker(unitVec: BabylonVector3): void { pickingMeasure.drawMeasureMarkerImpl(this, unitVec); }
	drawMeasureArc(a: BabylonVector3, b: BabylonVector3): void { pickingMeasure.drawMeasureArcImpl(this, a, b); }
	emitSkyReadout(): void { pickingMeasure.emitSkyReadoutImpl(this); }
	skyReadoutFromPointer(): SkyReadoutInfo | null { return pickingMeasure.skyReadoutFromPointerImpl(this); }
	skyReadoutFromVector(vec: BabylonVector3): SkyReadoutInfo | null { return pickingMeasure.skyReadoutFromVectorImpl(this, vec); }
	setReadoutContext(jd: number, observer?: { lat: number; lon: number; jd?: number } | null): void { pickingMeasure.setReadoutContextImpl(this, jd, observer); }

	_cancelFlyTo(): void { cameraFly.cancelFlyToImpl(this); }
	_animateCameraFly(opts: CameraFlyOptions): void { cameraFly.animateCameraFlyImpl(this, opts); }
	resetView(): void { cameraFly.resetViewImpl(this); }
	zoomBy(factor: number): void { cameraFly.zoomByImpl(this, factor); }
	setTargetTracking(locked: boolean, itemOrStar?: CelestialItem | SelectedTargetState | null): boolean { return cameraFly.setTargetTrackingImpl(this, locked, itemOrStar); }
	setSelectionHighlight(mesh: BabylonMesh | null, item: CelestialItem | null): void { cameraFly.setSelectionHighlightImpl(this, mesh, item); }
	ensureSelectionReticle(): void { cameraFly.ensureSelectionReticleImpl(this); }
	updateSelectionReticlePosition(): void { cameraFly.updateSelectionReticlePositionImpl(this); }
	flyTo(itemOrKey: string | CelestialItem | null | undefined, opts: { lock?: boolean; fov?: number } = {}): CelestialItem | boolean { return cameraFly.flyToImpl(this, itemOrKey, opts); }
	pulseLocate(mesh: BabylonMesh): void { cameraFly.pulseLocateImpl(this, mesh); }

	applyGridGroupVisibility(group: BabylonTransformNode, on: boolean): void { visibilityLoop.applyGridGroupVisibilityImpl(this, group, on); }
	applyLayerVisibility(): void { visibilityLoop.applyLayerVisibilityImpl(this); }
	layerAllowsMesh(mesh: BabylonMesh | null | undefined): boolean { return visibilityLoop.layerAllowsMeshImpl(this, mesh); }
	getTelemetrySnapshot(): PlanetariumTelemetry | null { return visibilityLoop.getTelemetrySnapshotImpl(this); }
	_emitTelemetryIfNeeded(force = false): void { visibilityLoop.emitTelemetryIfNeededImpl(this, force); }
	_renderTick(): void { visibilityLoop.renderTickImpl(this); }
	_startRenderLoop(): void { visibilityLoop.startRenderLoopImpl(this); }
	startRenderLoop(): void { this._startRenderLoop(); }
	stopRenderLoop(): void { visibilityLoop.stopRenderLoopImpl(this); }
	renderOnce(): void { visibilityLoop.renderOnceImpl(this); }
	requestRender(): void { this._renderRequested = true; }
	markCameraSettle(): void { visibilityLoop.markCameraSettleImpl(this); }
	setPlaying(playing: boolean): void { visibilityLoop.setPlayingImpl(this, playing); }
	dispose(): void { sceneSetup.disposeRendererScene(this); }
}

export { asterismColor, toSkyVector, toSkyVectorInto };
export default PlanetariumRenderer;
