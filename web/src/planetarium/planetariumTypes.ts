// Shared strict domain types for the 3D Planetarium subsystem.

import type { DateTime } from "./dateTime";
import type { Bsc5Star } from "./bsc5Catalog";
import type { DEFAULT_LAYERS } from "./planetariumConstants";
import type { PlanetariumSourceStatus } from "../platform/planetarium/planetariumState";

export type {
	AstroEventItem,
	FollowerMeshEntry,
	MeasureInfo,
	ModeBoundVisibilityItem,
	PendingCalibData,
	PendingFullRenderPayload,
	PerfLogRow,
	PlanetariumBabylonProps,
	PlanetariumBabylonState,
	PlanetariumMetrics,
	PlanetariumRequestOptions,
	PlanetariumTelemetry,
	ProjectableLineEntry,
	ProjectableMeshEntry,
	ProjectedBodyTelemetry,
	SceneDataSignatureState,
	SceneRequestSig,
	SearchSuggestion,
	SkyReadoutInfo,
} from "./planetariumUiTypes";

export type PlanetariumLayerKey = keyof typeof DEFAULT_LAYERS;
export type PlanetariumLayersMap = Record<PlanetariumLayerKey, boolean>;
export type PlanetariumViewMode = "ground" | "orbit";
export type PlanetariumDrawerKind = "layers" | "telemetry" | null;
export type NumericInput = number | string | null | undefined;

export interface FieldEntry<T = unknown> {
	value: T;
	name?: string[];
}

export interface DateFieldObject {
	year: number;
	month: number;
	date: number;
	ad?: number;
}

export interface PlanetariumFields {
	date?: FieldEntry<string | DateFieldObject>;
	time?: FieldEntry<string | DateTime>;
	zone?: FieldEntry<string>;
	lat?: FieldEntry<number | string>;
	lon?: FieldEntry<number | string>;
	gpsLat?: FieldEntry<number | string | null>;
	gpsLon?: FieldEntry<number | string | null>;
	name?: FieldEntry<string | null>;
	pos?: FieldEntry<string | null>;
	hsys?: FieldEntry<number>;
	[key: string]: FieldEntry<unknown> | undefined;
}

export interface PlanetariumChartParams {
	date?: string;
	time?: string;
	latitude?: number;
	longitude?: number;
	zone?: string;
	name?: string;
	pos?: string;
	cityName?: string;
	place?: string;
	hsys?: number;
	[key: string]: unknown;
}

export interface ObserverOverride {
	lat?: string | number;
	lon?: string | number;
	gpsLat: number;
	gpsLon: number;
	label: string;
	prevZone?: string;
}

export interface InitialObservationSnapshot {
	key?: string;
	time: DateTime;
	observerOverride: ObserverOverride | null;
	magLimit?: number;
}

export interface SkyCoordPoint {
	ra?: number | string | null;
	decl?: number | string | null;
	raJ2000?: number | string | null;
	declJ2000?: number | string | null;
	lon?: number | string | null;
	lat?: number | string | null;
	altitudeAppa?: number | string | null;
	altitudeTrue?: number | string | null;
	azimuth?: number | string | null;
	epoch?: string;
	kind?: string;
}

export interface RiseSetMoment {
	time?: string;
	jd?: number;
	hour?: number;
	iso?: string;
}

export interface RiseSetEntry {
	rise?: RiseSetMoment | null;
	transit?: RiseSetMoment | null;
	set?: RiseSetMoment | null;
}

export interface CelestialItem extends SkyCoordPoint {
	id?: string;
	name?: string;
	displayName?: string;
	properName?: string;
	bayer?: string;
	flamsteed?: string;
	constellation?: string;
	hr?: string | number | null;
	hipId?: string | number | null;
	layer?: string;
	type?: string;
	mag?: number | string | null;
	spectralClass?: string;
	colorTemperature?: number | null;
	colorIndex?: number | null;
	lonspeed?: number | null;
	latspeed?: number | null;
	dist?: number | null;
	visible?: boolean;
	horizonState?: string;
	ephemerisSource?: string;
	zodiacSign?: string;
	zodiacSignId?: string;
	zodiacDegree?: number;
	sign?: string;
	signlon?: number;
	house?: number | string | null;
	su28?: string;
	distanceStar?: string;
	riseSet?: RiseSetEntry;
	trueStar?: {
		ra?: number;
		decl?: number;
		azimuth?: number;
		altitudeTrue?: number;
		altitudeAppa?: number;
		name?: string;
	};
	_baseLon?: number;
	_baseLat?: number;
	_blendLon?: number;
	_blendLat?: number;
	_blendAt?: number;
}

export interface StarCatalogEntry extends CelestialItem {
	id: string;
	ra: number;
	decl: number;
	mag: number;
	bv?: number | null;
	k?: number | null;
	spectral?: string;
}

export interface HouseOverlayItem extends SkyCoordPoint {
	id?: string | number;
	name?: string;
	label?: string;
	lon: number;
}

export interface ZodiacOverlayItem {
	id?: string;
	label?: string;
	startLon?: number;
	endLon?: number;
	points?: SkyCoordPoint[];
}

export interface OverlayLineSet {
	key?: string;
	label?: string;
	points?: SkyCoordPoint[];
}

export interface PlanetariumOverlays {
	horizon?: OverlayLineSet;
	meridian?: OverlayLineSet;
	equator?: OverlayLineSet;
	ecliptic?: OverlayLineSet;
	houses?: HouseOverlayItem[];
	zodiac?: ZodiacOverlayItem[];
}

export interface PlanetariumTrailPoint {
	offsetDays?: number;
	ra: number;
	decl: number;
	lon?: number;
	lonspeed?: number;
	retrograde?: boolean;
}

export interface PlanetariumTrailItem {
	id: string;
	name?: string;
	points: PlanetariumTrailPoint[];
}

export interface MoonPhaseInfo {
	phaseName?: string;
	name?: string;
	illumination?: number;
	ageDays?: number;
	phaseAngle?: number;
}

export interface SkyStateInfo {
	mode?: string;
	sunAltitude?: number | null;
	moonPhase?: MoonPhaseInfo | null;
}

export interface SkyPaletteConfig {
	clear?: [number, number, number];
	zenith?: [number, number, number];
	sky?: [number, number, number];
	horizon?: [number, number, number];
	glow?: [number, number, number];
	glowAlpha?: number;
	skyGlowAlpha?: number;
	mistAlpha?: number;
	ground?: [number, number, number];
	panorama?: [number, number, number];
	land?: [number, number, number];
	paperArmillary?: boolean;
}

export interface ObserverDataInfo {
	date?: string;
	time?: string;
	zone?: string;
	lat?: number | string;
	lon?: number | string;
	gpsLat?: number | string;
	gpsLon?: number | string;
	jd?: number;
	locationName?: string;
}

export interface PlanetariumEvents {
	riseSet?: Record<string, RiseSetEntry>;
	fields?: string[];
	timeIsLocal?: boolean;
	note?: string;
}

export interface PlanetariumMeta {
	renderedCatalogCount?: number;
	catalogCount?: number;
	bsc5CatalogCount?: number;
	swissFixedStarCount?: number;
	starCatalogSource?: string;
	ephemerisSource?: string;
	ephemerisNotice?: string;
	starCatalogError?: string;
	[key: string]: unknown;
}

export interface PlanetariumSceneData {
	err?: string;
	observer?: ObserverDataInfo;
	bodies?: CelestialItem[];
	overlays?: PlanetariumOverlays;
	traditions?: {
		sanyuan?: unknown;
		su28?: CelestialItem[];
		beidou?: CelestialItem[];
		chineseAsterisms?: unknown;
	};
	constellations?: {
		lines?: unknown;
		bounds?: unknown;
	};
	stars?: {
		catalog?: Array<Bsc5Star | StarCatalogEntry>;
	};
	sky?: SkyStateInfo;
	sources?: Record<string, PlanetariumSourceStatus>;
	events?: PlanetariumEvents;
	trails?: PlanetariumTrailItem[];
	trailMeta?: { frame: string; coords: string[]; centerJd: number; note?: string };
	meta?: PlanetariumMeta;
}

export interface PlanetariumServiceResponse extends PlanetariumSceneData {
	Result?: PlanetariumSceneData;
}

export interface PlanetariumRequestParams {
	date: string;
	time: string;
	ad?: number;
	zone?: string;
	lat?: number | string;
	lon?: number | string;
	gpsLat?: number | string | null;
	gpsLon?: number | string | null;
	name?: string | null;
	pos?: string | null;
	hsys?: number;
	zodiacal?: number;
	siderealAyanamsa?: string;
	doubingSu28?: number;
	southchart?: number;
	starLimit?: number;
	includeOverlays?: boolean;
	includeTraditions?: boolean;
	includeTrails?: number | boolean;
	includeRiseSet?: number | boolean;
	[key: string]: unknown;
}
