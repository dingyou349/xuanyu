// Real-time playback animation loop, periodic ephemeris calibration,
// astronomical event calculation, and Julian-date clock formatting.

import type { DateTime } from "../dateTime";
import { fetchPlanetariumState } from "../planetariumService";
import { eclipticToEquatorial, riseTransitSet, sunEclipticLongitude } from "../planetariumProjection";
import { CALIB_MIN_WALL_MS, CALIB_SIM_GAP_DAYS } from "../planetariumConstants";
import { nowMs, observerFromFields } from "../planetariumMath";
import { buildPlaybackSyncParams, sceneTimeKey } from "../planetariumParams";
import type {
	AstroEventItem,
	PendingCalibData,
	PlanetariumBabylonState,
	PlanetariumServiceResponse,
} from "../planetariumTypes";
import type { BabylonHost, PlaybackCalibrationOptions } from "./babylonConstants";

export function setupPlaybackImpl(host: BabylonHost): void {
	if (host.playTimer) {
		cancelAnimationFrame(host.playTimer);
		host.playTimer = null;
	}
	const speed = Number(host.state.speed || 0);
	const byJump = !speed && Boolean(host._pauseByJump);
	host._pauseByJump = false;
	if (!speed) {
		const pauseTime = host.playbackLastFrameTime || host.state.time;
		host.playbackAnchorTime = null;
		host.playbackAnchorMs = 0;
		host.playbackLastFrameMs = 0;
		host.playbackLastStateMs = 0;
		host.playbackLastMetricMs = 0;
		if (host.renderer && host.state.data && !byJump) {
			host.renderer.updateProjectedTime(pauseTime, host.getEffectiveFields());
		}
		host._pendingCalib = null;
		if (!host._isUnmounted && !byJump) {
			host.setState(
				{ time: pauseTime && typeof pauseTime.clone === "function" ? pauseTime.clone() : pauseTime },
				() => {
					if (host._sceneSyncOnPause && !host._isUnmounted && !host.requestInFlight) {
						host._sceneSyncOnPause = false;
						host.requestSceneCalibration(host.state.time, "cache-stale-paused");
					}
				},
			);
		}
		host.playbackLastFrameTime = null;
		if (host.renderer && host.state.data && !byJump) {
			host.requestPlaybackCalibration(pauseTime, { force: true, displayTime: pauseTime });
		}
		return;
	}

	host.playbackAnchorMs = nowMs();
	const anchorBase = host.playbackLastFrameTime || host.state.time;
	host.playbackAnchorTime = typeof anchorBase.clone === "function" ? anchorBase.clone() : anchorBase;
	host.playbackLastFrameTime = null;
	host.playbackLastFrameMs = host.playbackAnchorMs;
	host.playbackLastStateMs = host.playbackAnchorMs;
	host.playbackLastMetricMs = host.playbackAnchorMs;

	const frame = () => {
		if (host._isUnmounted || Number(host.state.speed || 0) !== speed || !host.playbackAnchorTime) {
			host.playTimer = null;
			return;
		}
		const frameMs = nowMs();
		const elapsedSeconds = Math.max(0, (frameMs - host.playbackAnchorMs) / 1000);
		const next = host.playbackAnchorTime.clone();
		next.addSecond(speed * elapsedSeconds);
		host.playbackLastFrameTime = next;
		host.applyLocalPlaybackFrame(speed, next, frameMs);
		host.maybeSyncPlayback(speed, next);
		if (frameMs - host.playbackLastStateMs >= 120) {
			host.playbackLastStateMs = frameMs;
			const pc = host._pendingCalib;
			if (pc) {
				host._pendingCalib = null;
				host.setState((prev) => ({ time: next, ...host._mergeCalib(prev, pc) }));
			} else {
				host.setState({ time: next });
			}
		}
		host.playbackLastFrameMs = frameMs;
		host.playTimer = requestAnimationFrame(frame);
	};
	host.playTimer = requestAnimationFrame(frame);
}

export function applyLocalPlaybackFrameImpl(
	host: BabylonHost,
	_speed: number,
	frameTime?: DateTime,
	frameMs?: number,
): void {
	if (!host.renderer || !host.state.data) return;
	const renderMs = host.renderer.updateProjectedTime(frameTime || host.state.time, host.getEffectiveFields());
	const metricMs = frameMs || nowMs();
	if (metricMs - host.playbackLastMetricMs >= 500) {
		host.playbackLastMetricMs = metricMs;
		host.setState((prev) => ({
			metrics: { ...prev.metrics, renderMs, loadMs: 0 },
		}));
	}
}

export function maybeSyncPlaybackImpl(host: BabylonHost, speed: number, frameTime: DateTime): void {
	const now = nowMs();
	const aspeed = Math.abs(speed);
	let syncEvery = aspeed <= 60 ? 15000 : aspeed <= 86400 ? 7000 : 5000;
	if (host.state.selected && host.state.selected.layer === "body") {
		syncEvery = Math.min(syncEvery, 800);
	}
	const frameJd = frameTime ? frameTime.jdn || (typeof frameTime.calcJdn === "function" ? frameTime.calcJdn() : null) : null;
	const calibJd = host.renderer ? host.renderer._calibJd : null;
	const simGap =
		frameJd !== null && calibJd !== null && Number.isFinite(frameJd) && Number.isFinite(calibJd)
			? Math.abs(frameJd - calibJd)
			: 0;
	const simDue = simGap >= CALIB_SIM_GAP_DAYS && now - host.lastPlaybackSyncAt >= CALIB_MIN_WALL_MS;
	if (!simDue && now - host.lastPlaybackSyncAt < syncEvery) return;
	host.lastPlaybackSyncAt = now;
	host.requestPlaybackCalibration(frameTime);
}

export function mergeCalibImpl(
	prev: Readonly<PlanetariumBabylonState>,
	pc: PendingCalibData,
): Pick<PlanetariumBabylonState, "data" | "metrics"> {
	return {
		data: {
			...(prev.data || {}),
			bodies: pc.bodies || prev.data?.bodies,
			sky: pc.sky || prev.data?.sky,
			events: pc.events || prev.data?.events,
			meta: {
				...(prev.data?.meta || {}),
				...(pc.meta || {}),
				renderedCatalogCount: prev.data?.meta ? prev.data.meta.renderedCatalogCount : 0,
			},
		},
		metrics: { ...prev.metrics, apiMs: pc.apiMs, renderMs: pc.renderMs },
	};
}

export function flushPendingCalibImpl(host: BabylonHost): void {
	const pc = host._pendingCalib;
	if (pc) {
		host._pendingCalib = null;
		host.setState((prev) => host._mergeCalib(prev, pc));
	}
}

export async function requestPlaybackCalibrationImpl(
	host: BabylonHost,
	syncTimeArg?: DateTime,
	opts?: PlaybackCalibrationOptions,
): Promise<void> {
	if (!host.state.data) return;
	const force = Boolean(opts && opts.force);
	if (host.playbackSyncInFlight) {
		if (force) host._pendingForceCalib = { time: syncTimeArg, opts };
		return;
	}
	host.playbackSyncInFlight = true;
	const syncTime = syncTimeArg && typeof syncTimeArg.clone === "function" ? syncTimeArg.clone() : host.state.time.clone();
	const apiStarted = nowMs();
	const epoch = host._jumpEpoch || 0;
	try {
		const rsp = (await fetchPlanetariumState(
			buildPlaybackSyncParams(host.getEffectiveFields(), syncTime, host.planetariumExtras()),
		)) as PlanetariumServiceResponse | null;
		const data = rsp && rsp.Result ? rsp.Result : rsp;
		if (!data || data.err || host._isUnmounted || !host.renderer) return;
		if (epoch !== (host._jumpEpoch || 0)) return;
		const apiMs = Math.round(nowMs() - apiStarted);
		const playing = Number(host.state.speed || 0) !== 0;
		if (!playing && !force) return;
		const displayTime =
			opts?.displayTime && typeof opts.displayTime.clone === "function"
				? opts.displayTime.clone()
				: host.state.time && typeof host.state.time.clone === "function"
					? host.state.time.clone()
					: syncTime;
		const renderMs = host.renderer.applyPlaybackCalibration(data, syncTime, host.getEffectiveFields(), playing, displayTime);
		const pc: PendingCalibData = {
			bodies: data.bodies,
			sky: data.sky,
			events: data.events,
			meta: data.meta,
			apiMs,
			renderMs,
		};
		if (playing) {
			host._pendingCalib = pc;
		} else {
			host.setState((prev) => host._mergeCalib(prev, pc));
		}
	} finally {
		host.playbackSyncInFlight = false;
		const pf = host._pendingForceCalib;
		host._pendingForceCalib = null;
		const again = host._recalibAfterFlight;
		host._recalibAfterFlight = false;
		if (pf && !host._isUnmounted) {
			host.requestPlaybackCalibration(pf.time, pf.opts);
		} else if (again && !host._isUnmounted) {
			host.recalibratePlaybackNow();
		}
	}
}

export function recalibratePlaybackNowImpl(host: BabylonHost, landedKey?: string | null): void {
	if (!host.state.data) return;
	if (Number(host.state.speed || 0) === 0) {
		const cur = host.sceneTime();
		if (landedKey && cur && sceneTimeKey(cur) !== landedKey) {
			host.requestPlaybackCalibration(cur, { force: true, displayTime: cur });
		}
		return;
	}
	if (host.playbackSyncInFlight) {
		host._recalibAfterFlight = true;
		return;
	}
	host.requestPlaybackCalibration(host.sceneTime());
}

export function jdToClockImpl(host: BabylonHost, jd: number | null | undefined): string {
	const t = host.state.time;
	if (!t || jd === undefined || jd === null || !Number.isFinite(Number(jd))) return "--";
	let zoneJdn = 0;
	try {
		zoneJdn = typeof t.getZoneJdn === "function" ? t.getZoneJdn() : 0;
	} catch {
		zoneJdn = 0;
	}
	const locjdn = Number(jd) + zoneJdn + 0.5;
	let frac = locjdn - Math.floor(locjdn);
	if (frac < 0) frac += 1;
	const mins = ((Math.round(frac * 1440) % 1440) + 1440) % 1440;
	const hh = Math.floor(mins / 60);
	const mm = mins % 60;
	return `${`${hh}`.padStart(2, "0")}:${`${mm}`.padStart(2, "0")}`;
}

export function getAstronomicalEventsImpl(host: BabylonHost): AstroEventItem[] {
	const t = host.state.time;
	if (!t) return [];
	const noon = t.clone();
	noon.hour = 12;
	noon.minute = 0;
	noon.second = 0;
	noon.calcJdn();
	const obs = observerFromFields(host.getEffectiveFields(), host.state.data);
	const sunLon = sunEclipticLongitude(noon.jdn);
	const sunEq = eclipticToEquatorial(sunLon, 0, noon.jdn);
	if (!sunEq) return [];
	const sunRts = riseTransitSet(sunEq.ra, sunEq.decl, noon.jdn, obs, -0.833);
	const astroRts = riseTransitSet(sunEq.ra, sunEq.decl, noon.jdn, obs, -18);
	return [
		{ key: "sunrise", label: "日出", jd: sunRts.riseJd, clock: host.jdToClock(sunRts.riseJd) },
		{ key: "transit", label: "中天", jd: sunRts.transitJd, clock: host.jdToClock(sunRts.transitJd) },
		{ key: "sunset", label: "日落", jd: sunRts.setJd, clock: host.jdToClock(sunRts.setJd) },
		{ key: "astroDusk", label: "天文暮光", jd: astroRts.setJd, clock: host.jdToClock(astroRts.setJd) },
	].filter((e) => Number.isFinite(Number(e.jd)));
}
