// State fetch queue precedence, stale-response guarding, fast scene projection,
// and re-exports of state landing / background upgrade helpers.

import type { DateTime } from "../dateTime";
import { markPanelReady } from "../planetariumHelpers";
import { fetchPlanetariumState } from "../planetariumService";
import { PLANETARIUM_PERF_KEY } from "../planetariumConstants";
import { nowMs } from "../planetariumMath";
import {
	STALE_SCENE_SIG,
	buildInitialSceneParams,
	buildRequestParams,
	buildSceneSyncParams,
	cachePlanetariumState,
	isStarOnlyReason,
	sceneRequestSignature,
	sceneTimeKey,
} from "../planetariumParams";
import type { BabylonWindow } from "../babylonTypes";
import type {
	PendingFullRenderPayload,
	PerfLogRow,
	PlanetariumRequestOptions,
	PlanetariumSceneData,
	PlanetariumServiceResponse,
} from "../planetariumTypes";
import { USER_JUMP_REASONS, type BabylonHost } from "./babylonConstants";

export {
	bootstrapStateImpl,
	finishStateDataImpl,
	renderCachedStateImpl,
	scheduleBackgroundFullImpl,
	schedulePendingFullRenderImpl,
} from "./stateLandingController";

export function pushPerfLogImpl(host: BabylonHost, event: string, extra: Record<string, unknown> = {}): void {
	const row: PerfLogRow = { event, at: new Date().toISOString(), ...extra };
	if (typeof window !== "undefined") {
		const win = window as BabylonWindow;
		win[PLANETARIUM_PERF_KEY] = win[PLANETARIUM_PERF_KEY] || [];
		win[PLANETARIUM_PERF_KEY]!.push(row);
	}
	if (host._isUnmounted) return;
	host.setState((prev) => ({
		perfLog: [row].concat(prev.perfLog || []).slice(0, 8),
	}));
}

export function applyFastSceneChangeImpl(host: BabylonHost, reason?: string): void {
	if (!host.renderer || !host.state.data) {
		host.requestState({
			showLoading: false,
			reason,
			requestKind: "light",
			followupFull: true,
			syncLabel: "更新基础天空...",
		});
		return;
	}
	const renderMs = host.renderer.updateProjectedTime(host.sceneTime(), host.getEffectiveFields());
	host._sceneDataSig = STALE_SCENE_SIG;
	host.setState((prev) => ({
		syncing: true,
		syncLabel: "后台校准天空...",
		metrics: { ...prev.metrics, renderMs, loadMs: 0 },
	}));
	if (host._jumpFullPending) {
		host.requestState({ showLoading: false, reason: "jump", requestKind: "full", syncLabel: "重算此时天空..." });
		return;
	}
	host.scheduleBackgroundFull({ reason, syncLabel: "后台校准天空..." });
}

export async function requestSceneCalibrationImpl(
	host: BabylonHost,
	syncTimeArg?: DateTime,
	reason?: string,
): Promise<void> {
	if (host.sceneSyncInFlight || !host.state.data) return;
	host.sceneSyncInFlight = true;
	const syncTime = syncTimeArg && typeof syncTimeArg.clone === "function" ? syncTimeArg.clone() : host.state.time.clone();
	const fields = host.getEffectiveFields();
	const params = buildSceneSyncParams(fields, syncTime, host.planetariumExtras());
	const apiStarted = nowMs();
	const epoch = host._jumpEpoch || 0;
	const landSeq = host._sceneLandSeq || 0;
	let retry = false;
	try {
		const rsp = (await fetchPlanetariumState(params)) as PlanetariumServiceResponse | null;
		const data = rsp && rsp.Result ? rsp.Result : rsp;
		if (!data || data.err || host._isUnmounted || !host.renderer) return;
		if (epoch !== (host._jumpEpoch || 0) || landSeq !== (host._sceneLandSeq || 0)) return;
		const current = buildSceneSyncParams(host.getEffectiveFields(), host.sceneTime(), host.planetariumExtras());
		const checkKeys = ["date", "time", "ad", "zone", "lat", "lon", "gpsLat", "gpsLon"] as const;
		if (checkKeys.some((key) => params[key] !== current[key])) {
			if (Number(host.state.speed || 0) !== 0) host._sceneSyncOnPause = true;
			else retry = true;
			return;
		}
		const apiMs = Math.round(nowMs() - apiStarted);
		let renderMs = host.renderer.updateData(data, host.state.layers) || 0;
		renderMs += host.renderer.updateProjectedTime(host.sceneTime(), fields) || 0;
		host._sceneDataSig = STALE_SCENE_SIG;
		host.pushPerfLog("scene-sync", {
			reason,
			apiMs,
			renderMs,
			stars: data.meta ? data.meta.renderedCatalogCount : 0,
		});
		host.setState(
			(prev) => {
				const merged: PlanetariumSceneData = {
					...(prev.data || {}),
					...data,
					stars: prev.data?.stars ? prev.data.stars : data.stars,
					meta: {
						...(prev.data?.meta || {}),
						...(data.meta || {}),
						renderedCatalogCount: prev.data?.meta ? prev.data.meta.renderedCatalogCount : 0,
					},
				};
				const busy = Boolean(host.requestInFlight);
				return {
					data: merged,
					syncing: busy ? prev.syncing : false,
					syncLabel: busy ? prev.syncLabel : "",
					loading: false,
					metrics: { ...prev.metrics, apiMs, renderMs },
				};
			},
			() => {
				cachePlanetariumState(host.state.data);
				host.recalibratePlaybackNow(sceneTimeKey(syncTime));
			},
		);
	} finally {
		host.sceneSyncInFlight = false;
		if (retry && !host._isUnmounted && host.renderer && !host.requestInFlight) {
			host.requestSceneCalibration(host.state.time, "cache-stale-updated");
		}
	}
}

export async function requestStateImpl(host: BabylonHost, options: PlanetariumRequestOptions = {}): Promise<void> {
	const opts = options || {};
	if (host._isUnmounted) return;
	if (host.requestInFlight) {
		const narrow = (r?: string) => isStarOnlyReason(r) || r === "planet-trails";
		const queued = host.pendingRequestOptions;
		if (queued && !narrow(queued.reason) && narrow(opts.reason)) return;
		if (queued && queued.reason && USER_JUMP_REASONS.has(queued.reason) && (!opts.reason || !USER_JUMP_REASONS.has(opts.reason))) return;
		if (queued && narrow(queued.reason) && narrow(opts.reason) && queued.reason !== opts.reason) {
			host.pendingRequestOptions = { showLoading: false, reason: "pending-merged", requestKind: "full", syncLabel: "补全天空..." };
			return;
		}
		host.pendingRequestOptions = {
			showLoading: false,
			reason: opts.reason || "pending",
			requestKind: opts.requestKind || "full",
			syncLabel: opts.syncLabel,
			followupFull: opts.followupFull,
		};
		return;
	}

	host.requestInFlight = true;
	const seq = ++host.reqSeq;
	const started = nowMs();
	const requestKind = opts.requestKind === "light" ? "light" : "full";
	const syncLabel = opts.syncLabel || (requestKind === "light" ? "准备基础天空..." : "补全天空...");
	host.setState({ loading: false, syncing: true, syncLabel, error: null });

	const extras = host.planetariumExtras();
	const params =
		requestKind === "light"
			? buildInitialSceneParams(host.getEffectiveFields(), host.state.time, extras)
			: buildRequestParams(host.getEffectiveFields(), host.state.time, extras);
	const apiStarted = nowMs();
	let rsp: PlanetariumServiceResponse | null = null;
	try {
		rsp = (await fetchPlanetariumState(params)) as PlanetariumServiceResponse;
	} catch (err: unknown) {
		rsp = { err: err instanceof Error && err.message ? err.message : "天文馆数据载入失败" };
	}
	const apiMs = Math.round(nowMs() - apiStarted);
	if (seq !== host.reqSeq) {
		host.requestInFlight = false;
		host.flushPendingRequest();
		return;
	}
	const data = rsp && rsp.Result ? rsp.Result : rsp;
	if (host._isUnmounted) {
		host.requestInFlight = false;
		return;
	}
	if (!data || data.err) {
		host.pushPerfLog("request-error", { apiMs, err: data && data.err ? data.err : "empty" });
		host.setState(
			{
				loading: false,
				syncing: false,
				syncLabel: "",
				error: data && data.err ? data.err : "天文馆数据载入失败",
			},
			() => markPanelReady("planetarium"),
		);
		host.requestInFlight = false;
		host.flushPendingRequest();
		return;
	}
	const payload: PendingFullRenderPayload = {
		data,
		requestKind,
		started,
		apiMs,
		followupFull: opts.followupFull,
		reason: opts.reason,
		sig: sceneRequestSignature(params),
		supersedes: Boolean(host.pendingFullRender) && requestKind === "full",
	};
	if (
		requestKind === "full" &&
		nowMs() - host.lastInteractionAt < 700 &&
		(!opts.reason || !USER_JUMP_REASONS.has(opts.reason)) &&
		!host.pendingRequestOptions
	) {
		host.pendingFullRender = payload;
		host.requestInFlight = false;
		host.schedulePendingFullRender();
		return;
	}
	if (payload.supersedes) {
		host.pendingFullRender = null;
		if (host.pendingRenderTimer) {
			clearTimeout(host.pendingRenderTimer);
			host.pendingRenderTimer = null;
		}
	}
	host.finishStateData(payload);
}

export function flushPendingRequestImpl(host: BabylonHost): void {
	if (!host.pendingRequestOptions || host._isUnmounted || host.pendingFlushTimer) return;
	const opts = host.pendingRequestOptions;
	host.pendingRequestOptions = null;
	host.pendingFlushTimer = setTimeout(() => {
		host.pendingFlushTimer = null;
		host.requestState({ ...opts, showLoading: false });
	}, 0);
}
