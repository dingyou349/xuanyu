// UI, telemetry, projection registry, and React component state/props types for the 3D Planetarium.

import type { ReactNode } from "react";
import type { DateTime } from "./dateTime";
import type { BabylonMesh, BabylonVector3 } from "./babylonTypes";
import type {
	CelestialItem,
	InitialObservationSnapshot,
	ObserverOverride,
	PlanetariumChartParams,
	PlanetariumDrawerKind,
	PlanetariumEvents,
	PlanetariumFields,
	PlanetariumLayersMap,
	PlanetariumMeta,
	PlanetariumSceneData,
	PlanetariumViewMode,
	SkyCoordPoint,
	SkyStateInfo,
} from "./planetariumTypes";

export interface PlanetariumMetrics {
	fps: number;
	meshes: number;
	loadMs: number;
	apiMs: number;
	renderMs: number;
	runtimeLoadMs: number;
	firstReadyMs: number;
	releaseOk: string;
	catalogCount: number;
}

export interface PerfLogRow {
	event: string;
	at: string;
	apiMs?: number;
	renderMs?: number;
	totalMs?: number;
	stars?: number;
	skyMode?: string;
	err?: string;
	reason?: string;
	canvasReleased?: boolean;
	[key: string]: unknown;
}

export interface ProjectedBodyTelemetry {
	id: string;
	label: string;
	x: number;
	y: number;
	priority: number;
	body: CelestialItem;
}

export interface PlanetariumTelemetry {
	viewMode: PlanetariumViewMode;
	azimuthDeg: number;
	altitudeDeg: number;
	fovDeg: number;
	zoomPercent: number;
	eclipticLonDeg: number | null;
	width: number;
	height: number;
	projectedBodies: ProjectedBodyTelemetry[];
}

export interface MeasureInfo {
	stage: "first" | "done";
	startLabel?: string;
	endLabel?: string;
	separation?: number | null;
}

export interface SkyReadoutInfo {
	vector: { x: number; y: number; z: number };
	altitudeAppa: number;
	azimuth: number;
	ra: number | null;
	decl: number | null;
	eclLon: number | null;
	eclLat: number | null;
}

export interface SearchSuggestion {
	id: string;
	label: string;
	sub: string;
	tag: string;
	flyKey: string;
}

export interface AstroEventItem {
	key: string;
	label: string;
	jd?: number;
	clock: string;
}

export interface ModeBoundVisibilityItem {
	visibilityMode?: "allAbove" | "sourceAbove";
	visibilitySources?: SkyCoordPoint[];
	lastProjectedSources?: SkyCoordPoint[];
	lastProjectedSource?: SkyCoordPoint;
	lastProjected?: SkyCoordPoint;
	source?: SkyCoordPoint;
}

export interface ProjectableMeshEntry extends ModeBoundVisibilityItem {
	mesh: BabylonMesh;
	source: CelestialItem;
	radius: number;
}

export interface ProjectableLineEntry extends ModeBoundVisibilityItem {
	mesh: BabylonMesh;
	sources: SkyCoordPoint[];
	radius: number;
	innerRadius?: number;
}

export interface FollowerMeshEntry {
	mesh: BabylonMesh;
	targetId: string;
	offsetFactory?: (target: BabylonMesh) => BabylonVector3;
}

export interface PlanetariumRequestOptions {
	showLoading?: boolean;
	requestKind?: "light" | "full";
	reason?: string;
	syncLabel?: string;
	followupFull?: boolean;
}

export interface SceneRequestSig {
	scene: string;
	base: string;
	time: string;
}

export type SceneDataSignatureState = SceneRequestSig | Readonly<{ stale: true }> | null;

export interface PendingFullRenderPayload {
	data: PlanetariumSceneData;
	requestKind: "light" | "full";
	started: number;
	apiMs: number;
	followupFull?: boolean;
	reason?: string;
	sig?: SceneRequestSig;
	supersedes?: boolean;
}

export interface PendingCalibData {
	bodies?: CelestialItem[];
	sky?: SkyStateInfo;
	events?: PlanetariumEvents;
	meta?: PlanetariumMeta;
	apiMs: number;
	renderMs: number;
}

export interface PlanetariumBabylonProps {
	fields?: PlanetariumFields;
	fieldsAry?: unknown[];
	chartParams?: PlanetariumChartParams;
	theme?: string;
	active?: boolean;
	runtimeLoadMs?: number;
	viewSwitch?: ReactNode;
	initialObservation?: InitialObservationSnapshot | null;
	height?: number | string;
}

export interface PlanetariumBabylonState {
	time: DateTime;
	data: PlanetariumSceneData | null;
	selected: CelestialItem | null;
	searchQuery: string;
	searchMessage: string;
	searchFocused: boolean;
	searchHighlightIdx: number;
	activeDrawer: PlanetariumDrawerKind;
	activePresetId: string;
	trackingLocked: boolean;
	telemetryVisible: boolean;
	sheetDetent: number;
	telemetry: PlanetariumTelemetry;
	leftCollapsed: boolean;
	immersive: boolean;
	fullscreen: boolean;
	observerOverride: ObserverOverride | null;
	loading: boolean;
	syncing: boolean;
	syncLabel: string;
	error: string | null;
	speed: number;
	viewMode: PlanetariumViewMode;
	layers: PlanetariumLayersMap;
	magLimit: number;
	measureMode: boolean;
	measureInfo: MeasureInfo | null;
	skyReadout: SkyReadoutInfo | null;
	collapsedGroups: Set<string>;
	metrics: PlanetariumMetrics;
	perfLog: PerfLogRow[];
}
