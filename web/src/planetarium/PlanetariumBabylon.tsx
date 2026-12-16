import React, { Component, createRef, type ChangeEvent, type ReactNode } from "react";
import type { DateTime } from "./dateTime";
import type { GeoLocationRecord } from "./geoCoordModal";
import "../components/observatory/observatory-hud.css";
import {
	DEFAULT_LAYERS,
	PROFESSIONAL_LAYERS,
	STAR_MAG_LIMIT_MAX,
	STAR_MAG_LIMIT_MIN,
	type PlanetariumPreset,
} from "./planetariumConstants";
import {
	angularSeparationDeg,
	clamp,
	equatorialToEcliptic,
	horizontalToEquatorial,
	inverseRefractionDeg,
	nowMs,
	skyDirectionFromVector,
} from "./planetariumMath";
import { bodyName } from "./planetariumFormatters";
import { buildObservationTime, buildRequestParams, starLimitForMag } from "./planetariumParams";
import type PlanetariumRenderer from "./PlanetariumRenderer";
import { asterismColor } from "./PlanetariumRenderer";
import type {
	AstroEventItem,
	CelestialItem,
	PendingCalibData,
	PendingFullRenderPayload,
	PlanetariumBabylonProps,
	PlanetariumBabylonState,
	PlanetariumDrawerKind,
	PlanetariumFields,
	PlanetariumLayerKey,
	PlanetariumRequestOptions,
	PlanetariumRequestParams,
	PlanetariumSceneData,
	PlanetariumViewMode,
	SceneDataSignatureState,
	SearchSuggestion,
} from "./planetariumTypes";
import {
	PLANETARIUM_PAGE_SETTINGS,
	TELEMETRY_DEFAULT,
	type PendingForceCalibration,
	type PlaybackCalibrationOptions,
} from "./babylon/babylonConstants";
import * as requestCtrl from "./babylon/requestController";
import * as playbackCtrl from "./babylon/playbackController";
import * as jumpCtrl from "./babylon/jumpAndObserverController";
import * as interactionCtrl from "./babylon/interactionController";
import {
	PlanetariumBabylonStageView,
	type BabylonStageHost,
} from "./babylon/PlanetariumBabylonStageView";

class PlanetariumBabylon
	extends Component<PlanetariumBabylonProps, PlanetariumBabylonState>
	implements BabylonStageHost
{
	static supportsIntegratedViewSwitch = true;

	canvasRef = createRef<HTMLCanvasElement>();
	_stageRef = createRef<HTMLElement>();
	_pageRef = createRef<HTMLDivElement>();
	_searchInputRef = createRef<HTMLInputElement>();

	renderer: PlanetariumRenderer | null = null;
	_isUnmounted = false;
	_resizeObserver: ResizeObserver | null = null;
	_onFullscreenChange: (() => void) | null = null;
	_onVisibility: (() => void) | null = null;
	_scrubDebounce: ReturnType<typeof setTimeout> | null = null;
	_timeEditDebounce: ReturnType<typeof setTimeout> | null = null;
	_sheetDragStart: { y: number; detent: number } | null = null;
	private sheetDragRef = { current: null as { y: number; detent: number } | null };

	reqSeq = 0;
	requestInFlight = false;
	playbackSyncInFlight = false;
	sceneSyncInFlight = false;
	_sceneSyncOnPause = false;
	_jumpEpoch = 0;
	_jumpFullPending = false;
	_pauseByJump = false;
	_sceneLandSeq = 0;
	_sceneDataSig: SceneDataSignatureState = null;
	_recalibAfterFlight = false;
	_pendingForceCalib: PendingForceCalibration | null = null;
	_pendingCalib: PendingCalibData | null = null;
	_scrubLostFull = false;
	_starsWantFull = false;
	lastPlaySpeed = 60;

	pendingRequestOptions: PlanetariumRequestOptions | null = null;
	playTimer: number | null = null;
	playbackAnchorMs = 0;
	playbackAnchorTime: DateTime | null = null;
	playbackLastFrameTime: DateTime | null = null;
	playbackLastFrameMs = 0;
	playbackLastStateMs = 0;
	playbackLastMetricMs = 0;
	backgroundFullTimer: ReturnType<typeof setTimeout> | null = null;
	pendingRenderTimer: ReturnType<typeof setTimeout> | null = null;
	pendingFlushTimer: ReturnType<typeof setTimeout> | null = null;
	pendingFullRequest: PlanetariumRequestOptions | null = null;
	pendingFullRender: PendingFullRenderPayload | null = null;
	lastInteractionAt = 0;
	lastPlaybackSyncAt = 0;
	metricTimer: ReturnType<typeof setTimeout> | null = null;
	mountedAt = nowMs();
	firstReadyLogged = false;

	constructor(props: PlanetariumBabylonProps) {
		super(props);
		const savedTime = props.initialObservation?.time;
		const time = savedTime && typeof savedTime.clone === "function" ? savedTime.clone() : buildObservationTime(props.fields);
		const initialSettings = PLANETARIUM_PAGE_SETTINGS.load();
		this.state = {
			time,
			data: null,
			selected: null,
			searchQuery: "",
			searchMessage: "",
			searchFocused: false,
			searchHighlightIdx: -1,
			activeDrawer: null,
			activePresetId: "observatory",
			trackingLocked: false,
			telemetryVisible: Boolean(initialSettings.telemetryVisible),
			sheetDetent: 1,
			telemetry: TELEMETRY_DEFAULT,
			leftCollapsed: typeof window !== "undefined" ? window.innerWidth <= 768 : false,
			immersive: false,
			fullscreen: false,
			observerOverride: props.initialObservation?.observerOverride
				? { ...props.initialObservation.observerOverride }
				: null,
			loading: false,
			syncing: false,
			syncLabel: "",
			error: null,
			speed: 0,
			viewMode: "ground",
			layers: { ...DEFAULT_LAYERS },
			magLimit: initialSettings.magLimit,
			measureMode: false,
			measureInfo: null,
			skyReadout: null,
			collapsedGroups: new Set(["scales", "poles"]),
			metrics: {
				fps: 0,
				meshes: 0,
				loadMs: 0,
				apiMs: 0,
				renderMs: 0,
				runtimeLoadMs: props.runtimeLoadMs || 0,
				firstReadyMs: 0,
				releaseOk: "--",
				catalogCount: 0,
			},
			perfLog: [],
		};

		this.requestState = this.requestState.bind(this);
		this.bootstrapState = this.bootstrapState.bind(this);
		this.markInteraction = this.markInteraction.bind(this);
		this.scheduleBackgroundFull = this.scheduleBackgroundFull.bind(this);
		this.toggleLayer = this.toggleLayer.bind(this);
		this.changeMagLimit = this.changeMagLimit.bind(this);
		this.toggleMeasureMode = this.toggleMeasureMode.bind(this);
		this.changeSpeed = this.changeSpeed.bind(this);
		this.jumpNow = this.jumpNow.bind(this);
		this.jumpToTime = this.jumpToTime.bind(this);
		this.toggleImmersive = this.toggleImmersive.bind(this);
		this.toggleFullscreen = this.toggleFullscreen.bind(this);
		this.searchTarget = this.searchTarget.bind(this);
		this.setSearchQuery = this.setSearchQuery.bind(this);
		this.stepTime = this.stepTime.bind(this);
		this.toggleLeftPanel = this.toggleLeftPanel.bind(this);
		this.changeViewMode = this.changeViewMode.bind(this);
		this.changeObserverGeo = this.changeObserverGeo.bind(this);
		this.clearObserverOverride = this.clearObserverOverride.bind(this);
		this.changeObserverTime = this.changeObserverTime.bind(this);
		this.toggleDrawer = this.toggleDrawer.bind(this);
		this.applyObservatoryPreset = this.applyObservatoryPreset.bind(this);
		this.toggleTelemetryVisible = this.toggleTelemetryVisible.bind(this);
		this.scrubDayMinutes = this.scrubDayMinutes.bind(this);
		this.jumpToJd = this.jumpToJd.bind(this);
		this.focusSelectedTarget = this.focusSelectedTarget.bind(this);
		this.toggleTargetTracking = this.toggleTargetTracking.bind(this);
		this.askAboutSelected = this.askAboutSelected.bind(this);
		this.handleKeyDown = this.handleKeyDown.bind(this);
	}

	componentDidMount(): void { interactionCtrl.mountBabylonLifecycleImpl(this); }
	componentDidUpdate(prevProps: Readonly<PlanetariumBabylonProps>, prevState: Readonly<PlanetariumBabylonState>): void { interactionCtrl.updateBabylonLifecycleImpl(this, prevProps, prevState); }
	componentWillUnmount(): void { interactionCtrl.unmountBabylonLifecycleImpl(this); }
	markInteraction(): void { this.lastInteractionAt = nowMs(); }
	_applyRenderActivity(): void { interactionCtrl.applyRenderActivityImpl(this); }
	scheduleBackgroundFull(options: PlanetariumRequestOptions = {}): void { requestCtrl.scheduleBackgroundFullImpl(this, options); }
	schedulePendingFullRender(): void { requestCtrl.schedulePendingFullRenderImpl(this); }
	finishStateData(payload: PendingFullRenderPayload | null | undefined): void { requestCtrl.finishStateDataImpl(this, payload); }
	bootstrapState(): void { requestCtrl.bootstrapStateImpl(this); }
	renderCachedState(data: PlanetariumSceneData, onCommitted?: () => void): void { requestCtrl.renderCachedStateImpl(this, data, onCommitted); }
	pushPerfLog(event: string, extra: Record<string, unknown> = {}): void { requestCtrl.pushPerfLogImpl(this, event, extra); }
	getEffectiveFields(): PlanetariumFields { return jumpCtrl.getEffectiveFieldsImpl(this); }
	changeObserverGeo(rec: GeoLocationRecord | null | undefined): void { jumpCtrl.changeObserverGeoImpl(this, rec); }
	clearObserverOverride(): void { jumpCtrl.clearObserverOverrideImpl(this); }
	resetExtrapolationBaseline(): void { jumpCtrl.resetExtrapolationBaselineImpl(this); }
	discardInFlightSceneData(): void { jumpCtrl.discardInFlightSceneDataImpl(this); }
	beginDiscreteJump(): void { jumpCtrl.beginDiscreteJumpImpl(this); }
	changeObserverTime(res: { value?: DateTime | null; confirmed?: boolean } | null | undefined): void { jumpCtrl.changeObserverTimeImpl(this, res); }
	setupPlayback(): void { playbackCtrl.setupPlaybackImpl(this); }
	applyLocalPlaybackFrame(speed: number, frameTime?: DateTime, frameMs?: number): void { playbackCtrl.applyLocalPlaybackFrameImpl(this, speed, frameTime, frameMs); }
	maybeSyncPlayback(speed: number, frameTime: DateTime): void { playbackCtrl.maybeSyncPlaybackImpl(this, speed, frameTime); }
	_mergeCalib(prev: Readonly<PlanetariumBabylonState>, pc: PendingCalibData): Pick<PlanetariumBabylonState, "data" | "metrics"> { return playbackCtrl.mergeCalibImpl(prev, pc); }
	flushPendingCalib(): void { playbackCtrl.flushPendingCalibImpl(this); }
	async requestPlaybackCalibration(syncTimeArg?: DateTime, opts?: PlaybackCalibrationOptions): Promise<void> { return playbackCtrl.requestPlaybackCalibrationImpl(this, syncTimeArg, opts); }
	recalibratePlaybackNow(landedKey?: string | null): void { playbackCtrl.recalibratePlaybackNowImpl(this, landedKey); }
	applyFastSceneChange(reason?: string): void { requestCtrl.applyFastSceneChangeImpl(this, reason); }
	async requestSceneCalibration(syncTimeArg?: DateTime, reason?: string): Promise<void> { return requestCtrl.requestSceneCalibrationImpl(this, syncTimeArg, reason); }
	async requestState(options: PlanetariumRequestOptions = {}): Promise<void> { return requestCtrl.requestStateImpl(this, options); }
	flushPendingRequest(): void { requestCtrl.flushPendingRequestImpl(this); }

	sceneTime(): DateTime {
		if (Number(this.state.speed || 0) !== 0 && this.playbackLastFrameTime) return this.playbackLastFrameTime;
		return this.state.time;
	}
	refractionActiveState(): boolean { return this.state.viewMode === "ground" && Boolean(this.state.layers && this.state.layers.atmosphere); }
	toggleLayer(key: PlanetariumLayerKey): void {
		this.setState((prev) => ({ layers: { ...prev.layers, [key]: !prev.layers[key] } }), () => PLANETARIUM_PAGE_SETTINGS.save({ layers: this.state.layers }));
	}
	planetariumExtras(): Partial<PlanetariumRequestParams> {
		const extras: Partial<PlanetariumRequestParams> = { includeRiseSet: 1 };
		if (this.state.layers && this.state.layers.planetTrails) extras.includeTrails = 1;
		extras.starLimit = this._starsWantFull ? 9000 : starLimitForMag(this.state.magLimit);
		return extras;
	}
	toggleGroup(id: string): void {
		this.setState((prev) => {
			const next = new Set(prev.collapsedGroups);
			if (next.has(id)) next.delete(id);
			else next.add(id);
			return { collapsedGroups: next };
		});
	}
	changeMagLimit(e: number | ChangeEvent<HTMLInputElement>): void {
		const raw = typeof e === "number" ? e : e?.target?.value;
		const next = Number(raw);
		const magLimit = Number.isFinite(next) ? clamp(next, STAR_MAG_LIMIT_MIN, STAR_MAG_LIMIT_MAX) : STAR_MAG_LIMIT_MAX;
		PLANETARIUM_PAGE_SETTINGS.save({ magLimit });
		this.setState({ magLimit });
		this.renderer?.setMagLimit(magLimit);
	}
	toggleMeasureMode(): void {
		this.setState(
			(prev) => ({
				measureMode: !prev.measureMode,
				measureInfo: null,
				activeDrawer: !prev.measureMode ? "telemetry" : prev.activeDrawer === "telemetry" && !prev.selected ? null : prev.activeDrawer,
			}),
			() => this.renderer?.setMeasureMode(this.state.measureMode),
		);
	}
	applyPreset(): void {
		this.setState((prev) => ({ layers: { ...prev.layers, ...PROFESSIONAL_LAYERS }, collapsedGroups: new Set() }), () => PLANETARIUM_PAGE_SETTINGS.save({ layers: this.state.layers }));
	}
	applyObservatoryPreset(preset: PlanetariumPreset | null | undefined): void {
		if (!preset) return;
		const nextLayers = { ...DEFAULT_LAYERS, ...preset.layers };
		const nextMode = preset.viewMode || this.state.viewMode;
		PLANETARIUM_PAGE_SETTINGS.save({ layers: nextLayers, viewMode: nextMode });
		this.setState({ layers: nextLayers, viewMode: nextMode, activePresetId: preset.id });
	}
	toggleDrawer(drawer: Exclude<PlanetariumDrawerKind, null>): void {
		this.setState((prev) => ({ activeDrawer: prev.activeDrawer === drawer ? null : drawer, sheetDetent: prev.activeDrawer === drawer ? prev.sheetDetent : 1 }));
	}
	toggleTelemetryVisible(): void {
		this.setState((prev) => {
			const next = !prev.telemetryVisible;
			PLANETARIUM_PAGE_SETTINGS.save({ telemetryVisible: next });
			return { telemetryVisible: next };
		});
	}
	resetLayers(): void {
		this.setState({ layers: { ...DEFAULT_LAYERS }, activePresetId: "observatory", collapsedGroups: new Set(["scales", "poles"]) }, () => PLANETARIUM_PAGE_SETTINGS.save({ layers: this.state.layers }));
	}
	changeSpeed(speed: number): void {
		if (speed) {
			this.lastPlaySpeed = speed;
			this._pauseByJump = false;
		}
		this.lastPlaybackSyncAt = nowMs();
		this.setState({ speed });
	}
	changeViewMode(viewMode: PlanetariumViewMode): void {
		PLANETARIUM_PAGE_SETTINGS.save({ viewMode });
		this.setState({ viewMode });
	}
	jumpNow(): void { this.jumpToTime(buildObservationTime(this.props.fields)); }
	jumpToTime(time: DateTime | null | undefined): void { jumpCtrl.jumpToTimeImpl(this, time); }
	stepTime(amount: number, unit: "d" | "h"): void { jumpCtrl.stepTimeImpl(this, amount, unit); }
	setSearchQuery(e: string | ChangeEvent<HTMLInputElement>): void {
		const val = typeof e === "string" ? e : e?.target?.value ?? "";
		this.setState({ searchQuery: val, searchMessage: "", searchFocused: true, searchHighlightIdx: -1 });
	}
	getSearchSuggestions(): SearchSuggestion[] { return interactionCtrl.getSearchSuggestionsImpl(this); }
	selectSearchResult(entry: SearchSuggestion | null | undefined): void { interactionCtrl.selectSearchResultImpl(this, entry); }
	searchTarget(): void { interactionCtrl.searchTargetImpl(this); }
	scrubDayMinutes(nextMinutes: number): void { jumpCtrl.scrubDayMinutesImpl(this, nextMinutes); }
	jumpToJd(targetJd: number | undefined): void { jumpCtrl.jumpToJdImpl(this, targetJd); }
	getAstronomicalEvents(): AstroEventItem[] { return playbackCtrl.getAstronomicalEventsImpl(this); }
	focusSelectedTarget(): void {
		if (!this.renderer || !this.state.selected) return;
		this.renderer.flyTo(this.state.selected, { lock: false });
		this.setState({ trackingLocked: false });
	}
	toggleTargetTracking(): void {
		if (!this.renderer || !this.state.selected) return;
		const next = !this.state.trackingLocked;
		const ok = this.renderer.setTargetTracking(next, this.state.selected);
		this.setState({ trackingLocked: next ? Boolean(ok) : false });
	}
	selectProjectedBody(body: CelestialItem | null | undefined): void {
		if (!body) return;
		const nextSelect: CelestialItem = { ...body, displayName: bodyName(body), layer: "body" };
		this.setState({ selected: nextSelect, skyReadout: null, activeDrawer: "telemetry", trackingLocked: false });
		if (this.renderer) {
			const mesh = (body.id ? this.renderer.bodyMeshes[body.id] : undefined) || this.renderer.bodyMeshes[bodyName(body)] || null;
			this.renderer.setSelectionHighlight(mesh, nextSelect);
		}
	}
	askAboutSelected(): void { interactionCtrl.askAboutSelectedImpl(this); }
	handleKeyDown(e: KeyboardEvent): void { interactionCtrl.handleKeyDownImpl(this, e); }
	toggleLeftPanel(): void {
		this.setState((prev) => ({ leftCollapsed: !prev.leftCollapsed }), () => {
			if (this.renderer?.engine) setTimeout(() => this.renderer?.engine?.resize(), 120);
		});
	}
	toggleImmersive(): void {
		this.setState((prev) => ({ immersive: !prev.immersive }), () => {
			if (this.renderer?.engine) setTimeout(() => this.renderer?.engine?.resize(), 320);
		});
	}
	toggleFullscreen(): void { interactionCtrl.toggleFullscreenImpl(this); }
	jdToClock(jd: number | null | undefined): string { return playbackCtrl.jdToClockImpl(this, jd); }

	render(): ReactNode {
		return <PlanetariumBabylonStageView host={this} sheetDragRef={this.sheetDragRef} />;
	}
}

export type { PlanetariumBabylonProps, PlanetariumBabylonState };
export {
	PLANETARIUM_PAGE_SETTINGS,
	inverseRefractionDeg,
	horizontalToEquatorial,
	equatorialToEcliptic,
	skyDirectionFromVector,
	angularSeparationDeg,
	STAR_MAG_LIMIT_MIN,
	STAR_MAG_LIMIT_MAX,
	asterismColor,
	buildRequestParams,
};
export default PlanetariumBabylon;
