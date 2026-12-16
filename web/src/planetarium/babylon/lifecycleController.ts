// React lifecycle mount/update/unmount wiring, render activity gating,
// and fullscreen toggling for PlanetariumBabylon.

import { planetariumRenderGatingEnabled } from "../planetariumHelpers";
import { DEFAULT_LAYERS } from "../planetariumConstants";
import { buildObservationTime } from "../planetariumParams";
import PlanetariumRenderer from "../PlanetariumRenderer";
import type {
	PlanetariumBabylonProps,
	PlanetariumBabylonState,
	PlanetariumLayerKey,
} from "../planetariumTypes";
import { PLANETARIUM_PAGE_SETTINGS, type BabylonHost } from "./babylonConstants";

type FullscreenDoc = Document & {
	webkitFullscreenElement?: Element | null;
	mozFullScreenElement?: Element | null;
	msFullscreenElement?: Element | null;
	webkitExitFullscreen?: () => void;
};

type FullscreenEl = HTMLElement & {
	webkitRequestFullscreen?: () => void;
};

export function mountBabylonLifecycleImpl(host: BabylonHost): void {
	host._isUnmounted = false;
	host._onFullscreenChange = () => {
		const doc = document as FullscreenDoc;
		const isFs = Boolean(
			doc.fullscreenElement ||
				doc.webkitFullscreenElement ||
				doc.mozFullScreenElement ||
				doc.msFullscreenElement,
		);
		if (host.state.fullscreen !== isFs) {
			host.setState({ fullscreen: isFs });
		}
		setTimeout(() => {
			host.renderer?.engine?.resize();
		}, 100);
	};
	document.addEventListener("fullscreenchange", host._onFullscreenChange);
	document.addEventListener("webkitfullscreenchange", host._onFullscreenChange);
	window.addEventListener("keydown", host.handleKeyDown);

	if (typeof ResizeObserver !== "undefined" && host._stageRef.current) {
		host._resizeObserver = new ResizeObserver(() => {
			host.renderer?.engine?.resize();
		});
		host._resizeObserver.observe(host._stageRef.current);
	}

	if (host.canvasRef.current) {
		host.renderer = new PlanetariumRenderer(
			host.canvasRef.current,
			(selected) => {
				if (host._isUnmounted) return;
				host.setState({ selected, skyReadout: null, activeDrawer: "telemetry", trackingLocked: false });
			},
			(metrics) => {
				if (!host.metricTimer) {
					host.metricTimer = setTimeout(() => {
						host.metricTimer = null;
						if (host._isUnmounted) return;
						host.setState((prev) => ({ metrics: { ...prev.metrics, ...metrics } }));
					}, 500);
				}
			},
			host.markInteraction,
		);
		host.renderer.onMeasure = (info) => {
			if (host._isUnmounted) return;
			host.setState((prev) => ({ measureInfo: info, activeDrawer: info ? "telemetry" : prev.activeDrawer }));
		};
		host.renderer.onSkyReadout = (readout) => {
			if (host._isUnmounted) return;
			host.setState({ skyReadout: readout, selected: null, activeDrawer: "telemetry", trackingLocked: false });
		};
		host.renderer.onTelemetry = (telemetry) => {
			if (host._isUnmounted || !telemetry) return;
			host.setState({ telemetry });
		};
		host.renderer.onTrackingChange = (trackingLocked) => {
			if (host._isUnmounted) return;
			host.setState({ trackingLocked: Boolean(trackingLocked) });
		};
		host.renderer.setMagLimit(host.state.magLimit);
	}

	const savedView = PLANETARIUM_PAGE_SETTINGS.load();
	const savedLayers = savedView.layers || DEFAULT_LAYERS;
	const restore: Partial<PlanetariumBabylonState> = {};
	const layerKeys = Object.keys(DEFAULT_LAYERS) as PlanetariumLayerKey[];
	if (layerKeys.some((k) => savedLayers[k] !== DEFAULT_LAYERS[k])) {
		restore.layers = { ...DEFAULT_LAYERS, ...savedLayers };
	}
	if (savedView.viewMode && savedView.viewMode !== host.state.viewMode) {
		restore.viewMode = savedView.viewMode;
	}
	if (savedView.telemetryVisible !== undefined && savedView.telemetryVisible !== host.state.telemetryVisible) {
		restore.telemetryVisible = Boolean(savedView.telemetryVisible);
	}
	if (Object.keys(restore).length) {
		host.setState(restore as Pick<PlanetariumBabylonState, keyof PlanetariumBabylonState>);
	}

	host._onVisibility = () => {
		host._applyRenderActivity();
	};
	document.addEventListener("visibilitychange", host._onVisibility);
	host.bootstrapState();
	host._applyRenderActivity();
}

export function updateBabylonLifecycleImpl(
	host: BabylonHost,
	prevProps: Readonly<PlanetariumBabylonProps>,
	prevState: Readonly<PlanetariumBabylonState>,
): void {
	if (prevState.layers !== host.state.layers && host.renderer) {
		host.renderer.setLayers(host.state.layers);
		if (prevState.layers.atmosphere !== host.state.layers.atmosphere) {
			host.renderer.refreshSky();
		}
		if (prevState.layers.ground !== host.state.layers.ground) {
			host.renderer.refreshGroundLayer();
		}
		host.renderer._buildOffLayers(false);
		if (host.state.layers.xingguan && !prevState.layers.xingguan && host.renderer.lastData) {
			host.renderer.ensureChineseAsterismsBuilt();
		}
		host.renderer.updateProjectedTime(host.sceneTime(), host.getEffectiveFields(), host.refractionActiveState());
		if (
			host.state.layers.planetTrails &&
			!prevState.layers.planetTrails &&
			!(host.state.data && Array.isArray(host.state.data.trails) && host.state.data.trails.length)
		) {
			host.requestState({ requestKind: "full", reason: "planet-trails", syncLabel: "计算行星轨迹..." });
		}
	}
	if (prevState.speed !== host.state.speed) {
		host.setupPlayback();
		host.renderer?.setPlaying(host.state.speed !== 0);
	}
	if (prevState.viewMode !== host.state.viewMode && host.renderer) {
		host.renderer.setViewMode(host.state.viewMode);
		host.renderer.updateProjectedTime(host.sceneTime(), host.getEffectiveFields(), host.refractionActiveState());
	}
	if (prevProps.fields !== host.props.fields) {
		const time = buildObservationTime(host.props.fields);
		host.playbackLastFrameTime = null;
		host.beginDiscreteJump();
		host.setState({ time, selected: null, speed: 0 }, () =>
			host.requestState({ requestKind: "full", reason: "fields", syncLabel: "重算此时天空..." }),
		);
	}
}

export function unmountBabylonLifecycleImpl(host: BabylonHost): void {
	host._isUnmounted = true;
	if (host._resizeObserver) {
		host._resizeObserver.disconnect();
		host._resizeObserver = null;
	}
	if (host._onFullscreenChange) {
		document.removeEventListener("fullscreenchange", host._onFullscreenChange);
		document.removeEventListener("webkitfullscreenchange", host._onFullscreenChange);
		host._onFullscreenChange = null;
	}
	window.removeEventListener("keydown", host.handleKeyDown);
	if (host._scrubDebounce) {
		clearTimeout(host._scrubDebounce);
		host._scrubDebounce = null;
	}
	if (host._onVisibility) {
		document.removeEventListener("visibilitychange", host._onVisibility);
		host._onVisibility = null;
	}
	if (host._timeEditDebounce) {
		clearTimeout(host._timeEditDebounce);
		host._timeEditDebounce = null;
	}
	host.pushPerfLog("release", { canvasReleased: true });
	if (host.playTimer) {
		cancelAnimationFrame(host.playTimer);
		host.playTimer = null;
	}
	if (host.metricTimer) {
		clearTimeout(host.metricTimer);
		host.metricTimer = null;
	}
	if (host.backgroundFullTimer) {
		clearTimeout(host.backgroundFullTimer);
		host.backgroundFullTimer = null;
	}
	if (host.pendingRenderTimer) {
		clearTimeout(host.pendingRenderTimer);
		host.pendingRenderTimer = null;
	}
	if (host.pendingFlushTimer) {
		clearTimeout(host.pendingFlushTimer);
		host.pendingFlushTimer = null;
	}
	if (host.renderer) {
		host.renderer.dispose();
		host.renderer = null;
	}
}

export function applyRenderActivityImpl(host: BabylonHost): void {
	if (!host.renderer) return;
	const gate = planetariumRenderGatingEnabled();
	const hidden = typeof document !== "undefined" && document.hidden;
	const shouldRun = gate ? host.props.active !== false && !hidden : true;
	if (shouldRun) {
		host.renderer.startRenderLoop();
		host.renderer.renderOnce();
	} else {
		host.renderer.stopRenderLoop();
	}
}

export function toggleFullscreenImpl(host: BabylonHost): void {
	const doc = document as FullscreenDoc;
	const pageEl = (host._pageRef.current || document.querySelector(".xuanyu-planetarium-page")) as FullscreenEl | null;
	const isCurrentlyFs = Boolean(doc.fullscreenElement || doc.webkitFullscreenElement || host.state.fullscreen);

	if (!isCurrentlyFs) {
		host.setState({ fullscreen: true }, () => {
			if (pageEl?.requestFullscreen) {
				pageEl.requestFullscreen().catch(() => {});
			} else if (pageEl?.webkitRequestFullscreen) {
				pageEl.webkitRequestFullscreen();
			}
			if (host.renderer?.engine) {
				setTimeout(() => host.renderer?.engine?.resize(), 200);
			}
		});
	} else {
		host.setState({ fullscreen: false }, () => {
			if (doc.exitFullscreen && doc.fullscreenElement) {
				doc.exitFullscreen().catch(() => {});
			} else if (doc.webkitExitFullscreen && doc.webkitFullscreenElement) {
				doc.webkitExitFullscreen();
			}
			if (host.renderer?.engine) {
				setTimeout(() => host.renderer?.engine?.resize(), 200);
			}
		});
	}
}
