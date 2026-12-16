// Discrete time jumps, stepping, day scrubbing, JD jumps, observer geo overrides,
// and in-flight stale scene cancellation state machine.

import type { DateTime } from "../dateTime";
import type { GeoLocationRecord } from "../geoCoordModal";
import {
	convertLatToStr,
	convertLonToStr,
	dstAwareZoneAt,
	planetariumTimeEditDebounceEnabled,
} from "../planetariumHelpers";
import { STALE_SCENE_SIG } from "../planetariumParams";
import type { PlanetariumFields } from "../planetariumTypes";
import type { BabylonHost } from "./babylonConstants";

export function getEffectiveFieldsImpl(host: BabylonHost): PlanetariumFields {
	const fields: PlanetariumFields = host.props.fields || {};
	const observerOverride = host.state.observerOverride;
	if (!observerOverride) return fields;
	return {
		...fields,
		lat: { ...(fields.lat || { name: ["lat"] }), value: observerOverride.lat ?? observerOverride.gpsLat },
		lon: { ...(fields.lon || { name: ["lon"] }), value: observerOverride.lon ?? observerOverride.gpsLon },
		gpsLat: { ...(fields.gpsLat || { name: ["gpsLat"] }), value: observerOverride.gpsLat },
		gpsLon: { ...(fields.gpsLon || { name: ["gpsLon"] }), value: observerOverride.gpsLon },
		pos: { ...(fields.pos || { name: ["pos"] }), value: observerOverride.label },
	};
}

export function changeObserverGeoImpl(host: BabylonHost, rec: GeoLocationRecord | null | undefined): void {
	if (!rec) return;
	const gpsLat = rec.gpsLat !== undefined && rec.gpsLat !== null ? rec.gpsLat : rec.lat;
	const gpsLon = rec.gpsLng !== undefined && rec.gpsLng !== null ? rec.gpsLng : rec.lng;
	const prevZone =
		host.state.observerOverride?.prevZone
			? host.state.observerOverride.prevZone
			: (host.state.time && host.state.time.zone) || "";
	const base = host.playbackLastFrameTime || host.state.time;
	host.playbackLastFrameTime = null;
	host.discardInFlightSceneData();
	const time = base && typeof base.clone === "function" ? base.clone() : base;
	if (time && typeof time.setZone === "function") {
		try {
			if (rec.zone) {
				time.setZone(rec.zone);
			} else {
				const ds = typeof time.format === "function" ? time.format("YYYY-MM-DD") : undefined;
				const z = dstAwareZoneAt(gpsLat, gpsLon, ds);
				if (z && z.offset) time.setZone(z.offset);
			}
		} catch {
			// Retain existing timezone if inference fails.
		}
	}
	host.setState(
		{
			time,
			observerOverride: {
				lat: convertLatToStr(rec.lat),
				lon: convertLonToStr(rec.lng),
				gpsLat,
				gpsLon,
				label: rec.name ? `${rec.name}` : "自选观测点",
				prevZone,
			},
			selected: null,
			speed: 0,
		},
		() => host.applyFastSceneChange("observer"),
	);
}

export function clearObserverOverrideImpl(host: BabylonHost): void {
	if (!host.state.observerOverride) return;
	const prevZone = host.state.observerOverride.prevZone;
	let time = host.playbackLastFrameTime || host.state.time;
	host.playbackLastFrameTime = null;
	host.discardInFlightSceneData();
	if (prevZone && time && typeof time.setZone === "function" && time.zone !== prevZone) {
		time = typeof time.clone === "function" ? time.clone() : time;
		try {
			time.setZone(prevZone);
		} catch {
			// Retain current timezone.
		}
	}
	host.setState(
		{
			time,
			observerOverride: null,
			selected: null,
			speed: 0,
		},
		() => host.applyFastSceneChange("observer-reset"),
	);
}

export function resetExtrapolationBaselineImpl(host: BabylonHost): void {
	if (!host.renderer) return;
	host.renderer._calibJd = null;
	const meshes = host.renderer.projectableMeshes || [];
	meshes.forEach((item) => {
		if (item && item.source) {
			item.source._baseLon = undefined;
			item.source._baseLat = undefined;
		}
	});
}

export function discardInFlightSceneDataImpl(host: BabylonHost): void {
	host._jumpEpoch = (host._jumpEpoch || 0) + 1;
	host.reqSeq = (host.reqSeq || 0) + 1;
	host._pendingCalib = null;
	host._recalibAfterFlight = false;
	host._pendingForceCalib = null;
	host._sceneSyncOnPause = false;
	if (host.pendingRenderTimer) {
		clearTimeout(host.pendingRenderTimer);
		host.pendingRenderTimer = null;
	}
	host.pendingFullRender = null;
}

export function beginDiscreteJumpImpl(host: BabylonHost): void {
	host.resetExtrapolationBaseline();
	host.discardInFlightSceneData();
	host._jumpFullPending = true;
	host._pauseByJump = Number(host.state.speed || 0) !== 0;
	if (host.backgroundFullTimer) {
		clearTimeout(host.backgroundFullTimer);
		host.backgroundFullTimer = null;
	}
	host.pendingFullRequest = null;
	if (host.pendingFlushTimer) {
		clearTimeout(host.pendingFlushTimer);
		host.pendingFlushTimer = null;
	}
	host.pendingRequestOptions = null;
	if (host._scrubDebounce) {
		clearTimeout(host._scrubDebounce);
		host._scrubDebounce = null;
	}
	host._scrubLostFull = false;
	if (host._timeEditDebounce) {
		clearTimeout(host._timeEditDebounce);
		host._timeEditDebounce = null;
	}
	host._sceneDataSig = STALE_SCENE_SIG;
}

export function changeObserverTimeImpl(
	host: BabylonHost,
	res: { value?: DateTime | null; confirmed?: boolean } | null | undefined,
): void {
	const dt = res?.value && typeof res.value.clone === "function" ? res.value.clone() : res?.value || null;
	if (!dt) return;
	if (typeof dt.calcJdn === "function") {
		try {
			dt.calcJdn();
		} catch {
			// Retain current jdn value.
		}
	}
	host.beginDiscreteJump();
	host.playbackLastFrameTime = null;
	const confirmed = Boolean(res && res.confirmed);
	const fireRequest = () => {
		if (host._isUnmounted) return;
		host.requestState({ requestKind: "full", reason: "time-edit", syncLabel: "重算此时天空..." });
	};
	host.setState(
		{ time: dt, selected: null, speed: 0 },
		() => {
			if (host._timeEditDebounce) {
				clearTimeout(host._timeEditDebounce);
				host._timeEditDebounce = null;
			}
			if (confirmed || !planetariumTimeEditDebounceEnabled()) {
				fireRequest();
			} else {
				host._timeEditDebounce = setTimeout(() => {
					host._timeEditDebounce = null;
					fireRequest();
				}, 220);
			}
		},
	);
}

export function jumpToTimeImpl(host: BabylonHost, time: DateTime | null | undefined): void {
	if (!time) return;
	host.playbackLastFrameTime = null;
	host.beginDiscreteJump();
	host.setState({ time, speed: 0 }, () =>
		host.requestState({ requestKind: "full", reason: "jump", syncLabel: "重算此时天空..." }),
	);
}

export function stepTimeImpl(host: BabylonHost, amount: number, unit: "d" | "h"): void {
	const base = host.playbackLastFrameTime;
	host._pauseByJump = Number(host.state.speed || 0) !== 0;
	host.playbackLastFrameTime = null;
	const lostFull = Boolean(host.requestInFlight || host.pendingFullRender || host.sceneSyncInFlight || host._jumpFullPending);
	host.discardInFlightSceneData();
	host.setState(
		(prev) => {
			const next = (base && typeof base.clone === "function" ? base : prev.time).clone();
			next.addSecond(amount * (unit === "d" ? 86400 : 3600));
			return { time: next, speed: 0 };
		},
		() => {
			if (host.renderer && host.state.data) {
				host.applyLocalPlaybackFrame(0);
				host.requestPlaybackCalibration(host.state.time, { force: true });
				if (lostFull) {
					host.requestState({ showLoading: false, reason: "step-full", requestKind: "full", syncLabel: "补全天空..." });
				}
			} else {
				host.requestState({ showLoading: false, reason: "step" });
			}
		},
	);
}

export function scrubDayMinutesImpl(host: BabylonHost, nextMinutes: number): void {
	const base = host.playbackLastFrameTime || host.state.time;
	if (!base) return;
	const curMinutes = (base.hour || 0) * 60 + (base.minute || 0) + (base.second || 0) / 60;
	const deltaSec = Math.round((Number(nextMinutes) - curMinutes) * 60);
	if (Math.abs(deltaSec) < 1) return;
	host._pauseByJump = Number(host.state.speed || 0) !== 0;
	host.playbackLastFrameTime = null;
	const lostFull = Boolean(host.requestInFlight || host.pendingFullRender || host.sceneSyncInFlight || host._jumpFullPending);
	if (lostFull) host._scrubLostFull = true;
	host.discardInFlightSceneData();
	const next = base.clone();
	next.addSecond(deltaSec);
	host.setState({ time: next, speed: 0 }, () => {
		if (host.renderer && host.state.data) {
			host.applyLocalPlaybackFrame(0, next);
			if (host._scrubDebounce) clearTimeout(host._scrubDebounce);
			host._scrubDebounce = setTimeout(() => {
				host._scrubDebounce = null;
				const needFull = Boolean(host._scrubLostFull);
				host._scrubLostFull = false;
				if (!host._isUnmounted && host.renderer && host.state.data) {
					host.requestPlaybackCalibration(host.state.time, { force: true });
					if (needFull) {
						host.requestState({ showLoading: false, reason: "step-full", requestKind: "full", syncLabel: "补全天空..." });
					}
				}
			}, 180);
		} else if (host._scrubLostFull) {
			host._scrubLostFull = false;
			host.requestState({ showLoading: false, reason: "step-full", requestKind: "full", syncLabel: "补全天空..." });
		}
	});
}

export function jumpToJdImpl(host: BabylonHost, targetJd: number | undefined): void {
	const base = host.playbackLastFrameTime || host.state.time;
	if (!base || targetJd === undefined || !Number.isFinite(Number(targetJd))) return;
	const curJd = base.jdn || base.calcJdn();
	const deltaSec = Math.round((Number(targetJd) - curJd) * 86400);
	const next = base.clone();
	next.addSecond(deltaSec);
	if (Math.abs(deltaSec) > 86400 * 2) {
		host.jumpToTime(next);
		return;
	}
	host._pauseByJump = Number(host.state.speed || 0) !== 0;
	host.playbackLastFrameTime = null;
	const lostFull = Boolean(host.requestInFlight || host.pendingFullRender || host.sceneSyncInFlight || host._jumpFullPending);
	host.discardInFlightSceneData();
	host.setState({ time: next, speed: 0 }, () => {
		if (host.renderer && host.state.data) {
			host.applyLocalPlaybackFrame(0, next);
			host.requestPlaybackCalibration(host.state.time, { force: true });
			if (lostFull) {
				host.requestState({ showLoading: false, reason: "step-full", requestKind: "full", syncLabel: "补全天空..." });
			}
		} else {
			host.requestState({ showLoading: false, reason: "event-jump" });
		}
	});
}
