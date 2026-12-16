// Background full-sky upgrade scheduling, cached state bootstrap,
// and state payload landing (trails-only, stars-only, or full scene update).

import { markPanelReady } from "../planetariumHelpers";
import { nowMs } from "../planetariumMath";
import {
	STALE_SCENE_SIG,
	cachePlanetariumState,
	cachedStateMatches,
	getCachedPlanetariumState,
	isStarOnlyReason,
	starLimitForMag,
} from "../planetariumParams";
import type {
	PendingFullRenderPayload,
	PlanetariumRequestOptions,
	PlanetariumSceneData,
	SceneDataSignatureState,
	SceneRequestSig,
} from "../planetariumTypes";
import type { BabylonHost } from "./babylonConstants";

function isValidSceneSig(sig: SceneDataSignatureState): sig is SceneRequestSig {
	return Boolean(sig && sig !== STALE_SCENE_SIG && "scene" in sig);
}

export function scheduleBackgroundFullImpl(host: BabylonHost, options: PlanetariumRequestOptions = {}): void {
	if (host._isUnmounted) return;
	const keepQueued =
		host.pendingFullRequest &&
		!isStarOnlyReason(host.pendingFullRequest.reason) &&
		isStarOnlyReason(options.reason);
	if (!keepQueued) {
		host.pendingFullRequest = {
			showLoading: false,
			requestKind: "full",
			reason: options.reason || "background-full",
			syncLabel: options.syncLabel || "补全天空...",
		};
	}
	if (host.backgroundFullTimer) {
		clearTimeout(host.backgroundFullTimer);
		host.backgroundFullTimer = null;
	}
	const waitMs = Math.max(1800, 3200 - (nowMs() - host.lastInteractionAt));
	host.backgroundFullTimer = setTimeout(() => {
		host.backgroundFullTimer = null;
		if (host._isUnmounted || !host.pendingFullRequest) return;
		if (nowMs() - host.lastInteractionAt < 1400) {
			host.scheduleBackgroundFull(host.pendingFullRequest);
			return;
		}
		const request = host.pendingFullRequest;
		host.pendingFullRequest = null;
		host.requestState(request);
	}, waitMs);
}

export function schedulePendingFullRenderImpl(host: BabylonHost): void {
	if (host._isUnmounted || !host.pendingFullRender) return;
	if (host.pendingRenderTimer) {
		clearTimeout(host.pendingRenderTimer);
		host.pendingRenderTimer = null;
	}
	const waitMs = Math.max(1200, 2200 - (nowMs() - host.lastInteractionAt));
	host.pendingRenderTimer = setTimeout(() => {
		host.pendingRenderTimer = null;
		if (host._isUnmounted || !host.pendingFullRender) return;
		if (nowMs() - host.lastInteractionAt < 1200 || host.requestInFlight) {
			host.schedulePendingFullRender();
			return;
		}
		const pending = host.pendingFullRender;
		host.pendingFullRender = null;
		host.finishStateData(pending);
	}, waitMs);
}

export function finishStateDataImpl(host: BabylonHost, payload: PendingFullRenderPayload | null | undefined): void {
	const { requestKind, started, apiMs, followupFull, reason, sig } = payload || {};
	let data: PlanetariumSceneData | null = payload ? payload.data : null;
	if (!data || host._isUnmounted) {
		host.requestInFlight = false;
		return;
	}
	let renderMs = 0;
	let trailsOnly = false;
	const narrowOk = !(payload && payload.supersedes);
	const currentSig = host._sceneDataSig;
	const trailsSceneOk =
		!(sig && currentSig) ||
		(isValidSceneSig(currentSig) &&
			sig.base === currentSig.base &&
			(sig.time === currentSig.time || Number(host.state.speed || 0) !== 0));

	if (
		narrowOk &&
		trailsSceneOk &&
		reason === "planet-trails" &&
		host.renderer &&
		typeof host.renderer.applyPlanetTrails === "function" &&
		host.state.data &&
		Array.isArray(data.trails)
	) {
		const ms = host.renderer.applyPlanetTrails(data);
		if (ms >= 0) {
			trailsOnly = true;
			data = { ...host.state.data, trails: data.trails };
			if (isValidSceneSig(host._sceneDataSig) && sig) {
				host._sceneDataSig = { ...host._sceneDataSig, scene: sig.scene };
			}
			renderMs =
				ms +
				(host.renderer.updateProjectedTime(host.sceneTime(), host.getEffectiveFields(), host.refractionActiveState()) || 0);
		}
	}

	let starsOnly = false;
	if (
		narrowOk &&
		!trailsOnly &&
		isStarOnlyReason(reason) &&
		host.renderer &&
		typeof host.renderer.applyStarCatalog === "function" &&
		host.state.data &&
		sig &&
		isValidSceneSig(host._sceneDataSig) &&
		sig.scene === host._sceneDataSig.scene &&
		(sig.time === host._sceneDataSig.time || Number(host.state.speed || 0) !== 0) &&
		data.stars &&
		Array.isArray(data.stars.catalog)
	) {
		const ms = host.renderer.applyStarCatalog(data);
		if (ms >= 0) {
			starsOnly = true;
			const prevData = host.state.data;
			const nextMeta = data.meta || {};
			data = {
				...prevData,
				stars: { ...(prevData.stars || {}), catalog: data.stars.catalog },
				meta: {
					...(prevData.meta || {}),
					catalogCount: nextMeta.catalogCount,
					bsc5CatalogCount: nextMeta.bsc5CatalogCount,
					swissFixedStarCount: nextMeta.swissFixedStarCount,
					renderedCatalogCount: nextMeta.renderedCatalogCount,
				},
			};
			renderMs =
				ms +
				(host.renderer.updateProjectedTime(host.sceneTime(), host.getEffectiveFields(), host.refractionActiveState()) || 0);
		}
	}

	if (!trailsOnly && !starsOnly && host.renderer) {
		host._sceneDataSig = sig || null;
		host._jumpFullPending = false;
		renderMs = host.renderer.updateData(data, host.state.layers) || 0;
		renderMs += host.renderer.updateProjectedTime(host.sceneTime(), host.getEffectiveFields()) || 0;
		host._sceneLandSeq = (host._sceneLandSeq || 0) + 1;
		host._sceneSyncOnPause = false;
	}

	const landedScene = !trailsOnly && !starsOnly && Boolean(host.renderer);
	if (requestKind === "full") {
		cachePlanetariumState(trailsOnly || starsOnly ? payload!.data : data);
	}
	const firstReadyMs = host.firstReadyLogged ? host.state.metrics.firstReadyMs : Math.round(nowMs() - host.mountedAt);
	host.firstReadyLogged = true;
	const loadMs = Math.round(nowMs() - (started || 0));
	host.pushPerfLog(requestKind === "light" ? "light-ready" : "state-ready", {
		apiMs,
		renderMs,
		totalMs: loadMs,
		stars: data.meta ? data.meta.renderedCatalogCount : 0,
		skyMode: data.sky ? data.sky.mode : undefined,
	});

	const finalData = data;
	host.setState(
		(prev) => ({
			data: finalData,
			loading: false,
			syncing: Boolean(followupFull),
			syncLabel: followupFull ? "补全天空..." : "",
			error: null,
			metrics: {
				...prev.metrics,
				loadMs,
				apiMs: apiMs || 0,
				renderMs,
				firstReadyMs,
				catalogCount: finalData.meta ? Number(finalData.meta.renderedCatalogCount || 0) : 0,
			},
		}),
		() => {
			markPanelReady("planetarium");
			host.requestInFlight = false;
			if (landedScene && !host._isUnmounted) {
				host.recalibratePlaybackNow(sig ? sig.time : null);
			}
			host.flushPendingRequest();
			if (followupFull && !host._isUnmounted) {
				host.scheduleBackgroundFull({ reason: "background-full", syncLabel: "补全天空..." });
			}
			if (requestKind === "full" && !host._starsWantFull && starLimitForMag(host.state.magLimit) < 9000 && !host._isUnmounted) {
				host._starsWantFull = true;
				host.scheduleBackgroundFull({ reason: "star-complete", syncLabel: "补全恒星…" });
			}
		},
	);
}

export function bootstrapStateImpl(host: BabylonHost): void {
	const cached = getCachedPlanetariumState();
	if (cached && host.renderer) {
		const stale = !cachedStateMatches(cached, host.state.time, host.getEffectiveFields());
		host.renderCachedState(
			cached,
			stale
				? () => {
						if (!host._isUnmounted && !host.requestInFlight) {
							host.requestSceneCalibration(host.state.time, "cache-stale");
						}
					}
				: undefined,
		);
		if (stale) {
			host._sceneDataSig = STALE_SCENE_SIG;
		}
		return;
	}
	if (host.renderer) {
		host.renderer.createCardinals();
	}
	host.requestState({
		requestKind: "light",
		reason: "initial-light",
		syncLabel: "准备基础天空...",
		followupFull: true,
	});
}

export function renderCachedStateImpl(host: BabylonHost, data: PlanetariumSceneData, onCommitted?: () => void): void {
	const started = nowMs();
	let renderMs = 0;
	if (host.renderer) {
		host._sceneDataSig = null;
		renderMs = host.renderer.updateData(data, host.state.layers) || 0;
		renderMs += host.renderer.updateProjectedTime(host.sceneTime(), host.getEffectiveFields()) || 0;
	}
	const firstReadyMs = host.firstReadyLogged ? host.state.metrics.firstReadyMs : Math.round(nowMs() - host.mountedAt);
	host.firstReadyLogged = true;
	const totalMs = Math.round(nowMs() - started);
	host.pushPerfLog("cache-ready", {
		renderMs,
		totalMs,
		stars: data.meta ? data.meta.renderedCatalogCount : 0,
	});
	host.setState(
		(prev) => ({
			data,
			loading: false,
			syncing: false,
			syncLabel: "",
			error: null,
			metrics: {
				...prev.metrics,
				loadMs: totalMs,
				renderMs,
				firstReadyMs,
				catalogCount: data.meta ? Number(data.meta.renderedCatalogCount || 0) : 0,
			},
		}),
		onCommitted,
	);
	if (data?.meta && Number(data.meta.renderedCatalogCount) >= 5000) {
		host._starsWantFull = true;
	}
	if (
		!host._starsWantFull &&
		data?.meta &&
		Number(data.meta.renderedCatalogCount) > 0 &&
		Number(data.meta.renderedCatalogCount) < 5000 &&
		!host._isUnmounted
	) {
		host._starsWantFull = true;
		host.scheduleBackgroundFull({ reason: "star-complete-cache", syncLabel: "补全恒星…" });
	}
}
