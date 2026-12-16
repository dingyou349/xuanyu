// Shared constants, persisted page settings, and host contract for PlanetariumBabylon controllers.

import type { RefObject } from "react";
import type { DateTime } from "../dateTime";
import { definePageSettings, type PageSettingsStore } from "../planetariumHelpers";
import {
	DEFAULT_LAYERS,
	STAR_MAG_LIMIT_MAX,
	STAR_MAG_LIMIT_MIN,
	defaultPlanetariumMagLimit,
} from "../planetariumConstants";
import type PlanetariumRenderer from "../PlanetariumRenderer";
import type {
	AstroEventItem,
	CelestialItem,
	PendingCalibData,
	PendingFullRenderPayload,
	PerfLogRow,
	PlanetariumBabylonProps,
	PlanetariumBabylonState,
	PlanetariumFields,
	PlanetariumLayersMap,
	PlanetariumRequestOptions,
	PlanetariumRequestParams,
	PlanetariumSceneData,
	PlanetariumTelemetry,
	PlanetariumViewMode,
	SceneDataSignatureState,
	SearchSuggestion,
} from "../planetariumTypes";

export interface PlanetariumPageSettingsData extends Record<string, unknown> {
	layers: PlanetariumLayersMap;
	magLimit: number;
	viewMode: PlanetariumViewMode;
	telemetryVisible: boolean;
}

const layerSchemaKeys: Record<string, { def: boolean }> = {};
(Object.keys(DEFAULT_LAYERS) as Array<keyof typeof DEFAULT_LAYERS>).forEach((k) => {
	layerSchemaKeys[k] = { def: DEFAULT_LAYERS[k] };
});

export const PLANETARIUM_PAGE_SETTINGS: PageSettingsStore<PlanetariumPageSettingsData> =
	definePageSettings<PlanetariumPageSettingsData>("horosa.planetarium.settings.v1", {
		layers: { type: "map", keys: layerSchemaKeys },
		magLimit: {
			def: defaultPlanetariumMagLimit(),
			type: "number",
			min: STAR_MAG_LIMIT_MIN,
			max: STAR_MAG_LIMIT_MAX,
		},
		viewMode: { def: "ground", oneOf: ["ground", "orbit"] },
		telemetryVisible: { def: false, type: "boolean" },
	});

export const USER_JUMP_REASONS = new Set<string>(["jump", "fields", "time-edit"]);

export const SKY_MODE_CN: Record<string, string> = {
	day: "白昼",
	civilTwilight: "民用晨昏",
	nauticalTwilight: "航海晨昏",
	astronomicalTwilight: "天文晨昏",
	night: "夜",
};

export const HUD_QUICK_SPEEDS: ReadonlyArray<readonly [number, string]> = [
	[-3600, "-3600x"],
	[-60, "-60x"],
	[-1, "-1x"],
	[1, "1x"],
	[60, "60x"],
	[3600, "3600x"],
];

export const PLAYBACK_SPEEDS: ReadonlyArray<ReadonlyArray<readonly [number, string]>> = [
	[
		[1, "1x"],
		[60, "60x"],
		[360, "360x"],
		[1000, "1000x"],
		[3600, "3600x"],
		[10000, "10000x"],
		[86400, "日进"],
		[2592000, "月进"],
		[31536000, "年进"],
	],
	[
		[-1, "-1x"],
		[-60, "-60x"],
		[-360, "-360x"],
		[-1000, "-1000x"],
		[-3600, "-3600x"],
		[-10000, "-10000x"],
		[-86400, "日退"],
		[-2592000, "月退"],
		[-31536000, "年退"],
	],
];

export const TELEMETRY_DEFAULT: PlanetariumTelemetry = {
	viewMode: "ground",
	azimuthDeg: 180,
	altitudeDeg: 8.2,
	fovDeg: 62,
	zoomPercent: 100,
	eclipticLonDeg: null,
	width: 0,
	height: 0,
	projectedBodies: [],
};

export interface PlaybackCalibrationOptions {
	force?: boolean;
	displayTime?: DateTime;
}

export interface PendingForceCalibration {
	time?: DateTime;
	opts?: PlaybackCalibrationOptions;
}

export type BabylonSetState = {
	<K extends keyof PlanetariumBabylonState>(
		state:
			| ((
					prevState: Readonly<PlanetariumBabylonState>,
					props: Readonly<PlanetariumBabylonProps>,
			  ) => Pick<PlanetariumBabylonState, K> | PlanetariumBabylonState | null)
			| (Pick<PlanetariumBabylonState, K> | PlanetariumBabylonState | null),
		callback?: () => void,
	): void;
};

export interface BabylonHost {
	props: Readonly<PlanetariumBabylonProps>;
	state: Readonly<PlanetariumBabylonState>;
	setState: BabylonSetState;

	canvasRef: RefObject<HTMLCanvasElement | null>;
	_stageRef: RefObject<HTMLElement | null>;
	_pageRef: RefObject<HTMLDivElement | null>;
	_searchInputRef: RefObject<HTMLInputElement | null>;

	renderer: PlanetariumRenderer | null;
	_isUnmounted: boolean;
	_resizeObserver: ResizeObserver | null;
	_onFullscreenChange: (() => void) | null;
	_onVisibility: (() => void) | null;
	_scrubDebounce: ReturnType<typeof setTimeout> | null;
	_timeEditDebounce: ReturnType<typeof setTimeout> | null;
	_sheetDragStart: { y: number; detent: number } | null;

	reqSeq: number;
	requestInFlight: boolean;
	playbackSyncInFlight: boolean;
	sceneSyncInFlight: boolean;
	_sceneSyncOnPause: boolean;
	_jumpEpoch: number;
	_jumpFullPending: boolean;
	_pauseByJump: boolean;
	_sceneLandSeq: number;
	_sceneDataSig: SceneDataSignatureState;
	_recalibAfterFlight: boolean;
	_pendingForceCalib: PendingForceCalibration | null;
	_pendingCalib: PendingCalibData | null;
	_scrubLostFull: boolean;
	_starsWantFull: boolean;
	lastPlaySpeed: number;

	pendingRequestOptions: PlanetariumRequestOptions | null;
	playTimer: number | null;
	playbackAnchorMs: number;
	playbackAnchorTime: DateTime | null;
	playbackLastFrameTime: DateTime | null;
	playbackLastFrameMs: number;
	playbackLastStateMs: number;
	playbackLastMetricMs: number;
	backgroundFullTimer: ReturnType<typeof setTimeout> | null;
	pendingRenderTimer: ReturnType<typeof setTimeout> | null;
	pendingFlushTimer: ReturnType<typeof setTimeout> | null;
	pendingFullRequest: PlanetariumRequestOptions | null;
	pendingFullRender: PendingFullRenderPayload | null;
	lastInteractionAt: number;
	lastPlaybackSyncAt: number;
	metricTimer: ReturnType<typeof setTimeout> | null;
	mountedAt: number;
	firstReadyLogged: boolean;

	markInteraction(): void;
	_applyRenderActivity(): void;
	scheduleBackgroundFull(options?: PlanetariumRequestOptions): void;
	schedulePendingFullRender(): void;
	finishStateData(payload: PendingFullRenderPayload | null | undefined): void;
	bootstrapState(): void;
	renderCachedState(data: PlanetariumSceneData, onCommitted?: () => void): void;
	pushPerfLog(event: string, extra?: Record<string, unknown>): void;
	getEffectiveFields(): PlanetariumFields;
	resetExtrapolationBaseline(): void;
	discardInFlightSceneData(): void;
	beginDiscreteJump(): void;
	setupPlayback(): void;
	applyLocalPlaybackFrame(speed: number, frameTime?: DateTime, frameMs?: number): void;
	maybeSyncPlayback(speed: number, frameTime: DateTime): void;
	_mergeCalib(
		prev: Readonly<PlanetariumBabylonState>,
		pc: PendingCalibData,
	): Pick<PlanetariumBabylonState, "data" | "metrics">;
	flushPendingCalib(): void;
	requestPlaybackCalibration(syncTimeArg?: DateTime, opts?: PlaybackCalibrationOptions): Promise<void>;
	recalibratePlaybackNow(landedKey?: string | null): void;
	applyFastSceneChange(reason?: string): void;
	requestSceneCalibration(syncTimeArg?: DateTime, reason?: string): Promise<void>;
	requestState(options?: PlanetariumRequestOptions): Promise<void>;
	flushPendingRequest(): void;
	sceneTime(): DateTime;
	refractionActiveState(): boolean;
	planetariumExtras(): Partial<PlanetariumRequestParams>;
	changeSpeed(speed: number): void;
	jumpToTime(time: DateTime | null | undefined): void;
	getSearchSuggestions(): SearchSuggestion[];
	selectSearchResult(entry: SearchSuggestion | null | undefined): void;
	searchTarget(): void;
	getAstronomicalEvents(): AstroEventItem[];
	jdToClock(jd: number | null | undefined): string;
	handleKeyDown(e: KeyboardEvent): void;
	toggleImmersive(): void;
	toggleFullscreen(): void;
	toggleMeasureMode(): void;
}

export type PerfLogExtra = Omit<Partial<PerfLogRow>, "event" | "at">;
