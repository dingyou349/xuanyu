// Structural host contract and configuration interfaces for PlanetariumRenderer subsystems.

import type { DateTime } from "../dateTime";
import type { StarSearchIndex } from "../planetariumStarSearch";
import type {
	BabylonArcRotateCamera,
	BabylonCamera,
	BabylonColor3,
	BabylonDynamicTexture,
	BabylonEngine,
	BabylonFreeCamera,
	BabylonMesh,
	BabylonPointsCloudSystem,
	BabylonScene,
	BabylonStandardMaterial,
	BabylonTexture,
	BabylonTransformNode,
	BabylonVector3,
} from "../babylonTypes";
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
} from "../planetariumTypes";

export interface PointerDragState {
	id: number;
	x: number;
	y: number;
}

export interface ViewTransitionHandle {
	cancelled: boolean;
	cancel(): void;
}

export interface FlyAnimationHandle {
	cancelled: boolean;
	rafId: number;
}

export interface MeasureFirstPoint {
	vector: BabylonVector3;
	label: string;
	done: boolean;
}

export interface FollowStarTarget {
	ra?: number | string | null;
	decl?: number | string | null;
	raJ2000?: number | string | null;
	declJ2000?: number | string | null;
	epoch?: string;
	kind?: string;
	name?: string;
	hipId?: string | number | null;
	id?: string;
}

export interface SelectedTargetState extends CelestialItem {
	mesh: BabylonMesh | null;
}

export interface RendererMetrics {
	fps: number;
	meshes: number;
}

export interface CameraFlyOptions {
	duration?: number;
	onComplete?: () => void;
	target?: BabylonVector3;
	alpha?: number;
	beta?: number;
	radius?: number;
	rotX?: number;
	rotY?: number;
	fov?: number;
}

export interface CoordinateGridConfig {
	groupName: string;
	layerKey: PlanetariumLayerKey;
	observer?: ObserverDataInfo;
	color: BabylonColor3;
	alpha: number;
	radius: number;
	projectable: boolean;
	meridianStep: number;
	parallelStep: number;
	vRange: [number, number];
	skipPrincipal?: number;
	density?: number;
	polarFade?: boolean;
	emphasizeColure?: boolean;
	toAltAz: (u: number, v: number, jd: number, obs: { lat: number; lon: number; jd?: number }, refr: boolean) => SkyCoordPoint;
}

export interface CircleScaleConfig {
	groupName: string;
	observer?: ObserverDataInfo;
	projectable: boolean;
	baseRadius: number;
	minorStep?: number;
	step: number;
	range?: [number, number];
	tickColor?: BabylonColor3;
	labelColor?: string;
	fontPx?: number;
	labelFor?: (angle: number) => string | null;
	toAnchor: (angle: number, jd: number, obs: { lat: number; lon: number; jd?: number }, refr: boolean) => SkyCoordPoint | null;
}

export interface GridLabelsConfig {
	group: BabylonTransformNode;
	gridKey: PlanetariumLayerKey;
	kind: "horizontal" | "equatorial" | "ecliptic";
	observer?: ObserverDataInfo;
	color: string;
	tickColor?: BabylonColor3;
	radius: number;
}

export interface PoleConfig {
	id: string;
	name: string;
	ra?: number;
	decl?: number;
	lon?: number;
	lat?: number;
	color?: BabylonColor3;
	haloColor?: BabylonColor3;
	crossColor?: BabylonColor3;
	labelColor?: string;
	radius?: number;
	drawCross?: boolean;
	group: BabylonTransformNode;
	observer?: ObserverDataInfo;
}

export interface RendererHost {
	canvas: HTMLCanvasElement;
	onPick?: (item: CelestialItem) => void;
	onMetrics?: (metrics: RendererMetrics) => void;
	onInteraction?: () => void;
	onMeasure: ((info: MeasureInfo | null) => void) | null;
	onSkyReadout: ((readout: SkyReadoutInfo) => void) | null;
	onTelemetry: ((telemetry: PlanetariumTelemetry) => void) | null;
	onTrackingChange: ((locked: boolean) => void) | null;

	_loopRunning: boolean;
	_onDemand: boolean;
	_metricsThrottle: boolean;
	_playing: boolean;
	_renderRequested: boolean;
	_settleUntil: number;
	_lastIdleRender: number;
	_lastMetricEmit: number;
	_boundRenderTick: (() => void) | null;
	_pointerDomainPatched: boolean;
	_htmlLabelsActive: boolean;
	_flyAnim: FlyAnimationHandle | null;
	_selectedTarget: SelectedTargetState | null;
	_selectionReticle: BabylonTransformNode | null;
	_locateRing: BabylonMesh | null;
	_lastTelemetryAt: number;
	_themeObserver: MutationObserver | null;
	_skyPaintSig: string | null;
	_lastSyncedSkyMode: string | null;
	_followerMesh: BabylonMesh | null;
	_followMesh: BabylonMesh | null;
	_followStar: FollowStarTarget | null;
	_horizonTopAlt: number;
	_horizonBottomAlt: number;
	_calibJd: number | null;
	_analemmaJd: number;
	_lastProjectedTime: DateTime | null;
	_lastProjectedFields: PlanetariumFields | null | undefined;
	_precessionMatrix: number[] | null;
	_precessionMatrixJd: number;
	_eqScratch: { ra: number; decl: number } | null;
	_off: Partial<Record<PlanetariumLayerKey, boolean>>;
	_asterismsBuilt: boolean;
	_gridLodFactor: number | undefined;
	_readoutJd: number | null;
	_readoutObserver: { lat: number; lon: number; jd?: number } | null;

	engine: BabylonEngine | null;
	scene: BabylonScene | null;
	camera: BabylonCamera | null;
	groundCamera: BabylonFreeCamera | null;
	transitionCamera: BabylonFreeCamera | null;
	orbitCamera: BabylonArcRotateCamera | null;
	viewTransition: ViewTransitionHandle | null;
	pointerDrag: PointerDragState | null;
	wheelHandler: ((evt: WheelEvent) => void) | null;
	pointerDownHandler: ((evt: PointerEvent) => void) | null;
	pointerMoveHandler: ((evt: PointerEvent) => void) | null;
	pointerUpHandler: ((evt: PointerEvent) => void) | null;
	resizeHandler: (() => void) | null;

	sky: BabylonMesh | null;
	skyTexture: BabylonDynamicTexture | null;
	skyMat: BabylonStandardMaterial | null;
	horizonGlow: BabylonMesh | null;
	groundOccluder: BabylonMesh | null;
	groundMat: BabylonStandardMaterial | null;
	horizonPanorama: BabylonMesh | null;
	nadirCap: BabylonMesh | null;
	horizonMist: BabylonMesh | null;
	horizonMistTexture: BabylonDynamicTexture | null;
	landscapeMeshes: BabylonMesh[];
	glow: { dispose(): void } | null;
	milkyWayDome: BabylonMesh | null;
	milkyWayDomeTexture: BabylonDynamicTexture | null;
	milkyWayDomeMat: BabylonStandardMaterial | null;

	groups: BabylonTransformNode[];
	pickMeshes: BabylonMesh[];
	bodyMeshes: Record<string, BabylonMesh>;
	projectableMeshes: ProjectableMeshEntry[];
	projectableLines: ProjectableLineEntry[];
	followMeshes: FollowerMeshEntry[];

	starPcs: BabylonPointsCloudSystem | null;
	starMesh: BabylonMesh | null;
	starCount: number;
	starCatalog: CelestialItem[];
	starFullCatalog: CelestialItem[] | null;
	starBuiltMagLimit: number;
	starIndex: StarSearchIndex | null;
	starBuildPending: boolean;
	currentMoonPhase: MoonPhaseInfo | null;
	lastData: PlanetariumSceneData | null;
	disposed: boolean;
	viewMode: PlanetariumViewMode;
	layers: PlanetariumLayersMap;
	magLimit: number;
	measureMode: boolean;
	measureFirst: MeasureFirstPoint | null;
	measureMeshes: BabylonMesh[];

	isPaperTheme(): boolean;
	prefersReducedMotion(): boolean;
	refractionActive(): boolean;
	showBelowHorizon(): boolean;
	magVisible(mag: number | string | null | undefined): boolean;
	makeGroup(name: string): BabylonTransformNode;
	material(name: string, color: BabylonColor3, alpha?: number): BabylonStandardMaterial;
	createTextPlane(text: string, size?: number, color?: string, bg?: string): BabylonMesh;
	createLine(
		name: string,
		points: SkyCoordPoint[] | undefined,
		color: BabylonColor3,
		alpha: number,
		parent: BabylonTransformNode,
		radius?: number,
		projectable?: boolean,
	): BabylonMesh | null;
	createShortRadialLine(
		name: string,
		item: SkyCoordPoint | null | undefined,
		color: BabylonColor3,
		alpha: number,
		parent: BabylonTransformNode,
		outerRadius: number,
		innerRadius: number,
		projectable?: boolean,
	): BabylonMesh | null;
	registerProjectableMesh(mesh: BabylonMesh, source: CelestialItem, radius: number, options?: Partial<ProjectableMeshEntry> | null): void;
	registerProjectableLine(
		mesh: BabylonMesh,
		sources: SkyCoordPoint[],
		radius: number,
		innerRadius?: number,
		options?: Partial<ProjectableLineEntry> | null,
	): void;
	registerFollowerMesh(mesh: BabylonMesh, targetId: string, offsetFactory?: (target: BabylonMesh) => BabylonVector3): void;
	setGroundElementsEnabled(enabled: boolean): void;
	refreshGroundLayer(): void;
	updateGroundScenePosition(): void;
	createGroundMaterial(): BabylonStandardMaterial;
	createHorizonPanorama(): BabylonMesh;
	createNadirCap(parent: BabylonMesh, radius: number): BabylonMesh;
	shareNadirTexture(mat: BabylonStandardMaterial | null | undefined, tex: BabylonTexture | null | undefined): void;
	applyHorizonTexture(mat?: BabylonStandardMaterial | null): void;
	createHorizonMist(): BabylonMesh;
	updateSkyTexture(p: SkyPaletteConfig): void;
	skyModeFromSunAlt(alt: number | null | undefined): string | null;
	updateMilkyWayOrientation(jd: number, observer: { lat: number; lon: number }, applyRefraction: boolean): void;
	updateMilkyWayGlowState(): void;
	updateSky(data: PlanetariumSceneData): void;
	createCardinals(): void;
	cameraPosition(camera: BabylonCamera | null): BabylonVector3;
	cameraTarget(camera: BabylonCamera | null, fallbackDistance?: number): BabylonVector3;
	setFreeCameraView(camera: BabylonFreeCamera, position: BabylonVector3, target: BabylonVector3, fov: number): void;
	prepareOrbitDestination(): { position: BabylonVector3; target: BabylonVector3; fov: number };
	completeViewMode(nextMode: PlanetariumViewMode, nextCamera: BabylonCamera): void;
	animateViewTransition(nextMode: PlanetariumViewMode, nextCamera: BabylonCamera): void;
	setViewMode(mode: PlanetariumViewMode, animate?: boolean): void;
	_cancelFlyTo(): void;
	_animateCameraFly(opts: CameraFlyOptions): void;
	setTargetTracking(locked: boolean, itemOrStar?: CelestialItem | SelectedTargetState | null): boolean;
	setSelectionHighlight(mesh: BabylonMesh | null, item: CelestialItem | null): void;
	ensureSelectionReticle(): void;
	updateSelectionReticlePosition(): void;
	pulseLocate(mesh: BabylonMesh): void;
	createSurfaceTexture(id: string, phase: MoonPhaseInfo | null): BabylonDynamicTexture;
	configureSurfaceSampling(texture: BabylonDynamicTexture, wrapV: boolean): BabylonDynamicTexture;
	createBodyMaterial(body: CelestialItem): BabylonStandardMaterial;
	createBodyHalo(mesh: BabylonMesh, body: CelestialItem, group: BabylonTransformNode): void;
	createSaturnRing(mesh: BabylonMesh, group: BabylonTransformNode): void;
	createMoonPhaseDisc(body: CelestialItem, mesh: BabylonMesh, group: BabylonTransformNode): void;
	createBodies(bodies: CelestialItem[]): void;
	updateStars(stars: CelestialItem[]): void;
	reprojectStarsToDisplayTime(): void;
	updateBrightStars(stars: CelestialItem[]): void;
	createCoordinateGrid(cfg: CoordinateGridConfig): BabylonTransformNode;
	createCircleScale(cfg: CircleScaleConfig): BabylonTransformNode;
	createGridLabels(cfg: GridLabelsConfig): void;
	createOverlayLines(overlays: PlanetariumOverlays, observer: ObserverDataInfo): void;
	createHouseLabels(houses: HouseOverlayItem[], observer: { lat: number; lon: number; jd?: number }, parent: BabylonTransformNode): void;
	createZodiacSectors(zodiacItems: ZodiacOverlayItem[], observer: { lat: number; lon: number; jd?: number }): void;
	createPole(cfg: PoleConfig): BabylonMesh;
	createPoles(observer: ObserverDataInfo): BabylonTransformNode;
	createGalacticEquator(observer: ObserverDataInfo): BabylonTransformNode;
	createMilkyWay(observer: ObserverDataInfo): BabylonTransformNode;
	createEnclosures(observer: ObserverDataInfo): BabylonTransformNode;
	ensureChineseAsterismsBuilt(): void;
	createChineseAsterisms(observer: ObserverDataInfo): BabylonTransformNode;
	createPlanetTrails(data: PlanetariumSceneData): BabylonTransformNode;
	createConstellationLines(observer: ObserverDataInfo): BabylonTransformNode;
	createConstellationBounds(observer: ObserverDataInfo): BabylonTransformNode;
	createStarNames(stars: CelestialItem[], observer: ObserverDataInfo): BabylonTransformNode;
	createPrecessionCircle(observer: ObserverDataInfo): BabylonTransformNode;
	createAnalemma(observer: ObserverDataInfo, jdOverride?: number): BabylonTransformNode;
	rebuildAnalemma(jd: number, observer?: ObserverDataInfo): void;
	createSu28Sectors(items: CelestialItem[], observer: ObserverDataInfo): void;
	createSu28Grid(items: CelestialItem[], observer: ObserverDataInfo): BabylonTransformNode | null;
	createTraditionalLayer(kind: string, items: CelestialItem[], color: BabylonColor3, diameter?: number): void;
	_buildOffLayers(skipApply: boolean): boolean;
	clearData(): void;
	clearDynamicData(preserveStars?: boolean): void;
	updateFollowers(): void;
	updateProjectedTime(time: DateTime, fields?: PlanetariumFields | null, applyRefractionOverride?: boolean): number;
	pickXY(): { x: number; y: number };
	pickNearestStar(): CelestialItem | null;
	clearMeasureMeshes(): void;
	measurePointFromTap(hitMesh: BabylonMesh | null | undefined, hitBody: CelestialItem | null): { vector: BabylonVector3; label: string; readout?: SkyReadoutInfo } | null;
	handleMeasureTap(hitMesh: BabylonMesh | null | undefined, hitBody: CelestialItem | null): void;
	drawMeasureMarker(unitVec: BabylonVector3): void;
	drawMeasureArc(a: BabylonVector3, b: BabylonVector3): void;
	emitSkyReadout(): void;
	skyReadoutFromPointer(): SkyReadoutInfo | null;
	skyReadoutFromVector(vec: BabylonVector3): SkyReadoutInfo | null;
	setReadoutContext(jd: number, observer: { lat: number; lon: number; jd?: number }): void;
	applyLabelVisibility(): void;
	applyGridLod(): void;
	_resetGridLod(): void;
	applyModeBoundVisibility(): void;
	applyGridGroupVisibility(group: BabylonTransformNode, on: boolean): void;
	applyLayerVisibility(): void;
	layerAllowsMesh(mesh: BabylonMesh | null | undefined): boolean;
	getTelemetrySnapshot(): PlanetariumTelemetry | null;
	_emitTelemetryIfNeeded(force?: boolean): void;
	_renderTick(): void;
	_startRenderLoop(): void;
	requestRender(): void;
	markCameraSettle(): void;
	applyPlanetTrails?(data: PlanetariumSceneData): number;
	applyStarCatalog?(data: PlanetariumSceneData): number;
}
