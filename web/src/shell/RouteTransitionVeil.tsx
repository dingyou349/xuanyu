import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { REDUCED_MOTION } from "../design/motion";
import { useMediaQuery } from "../hooks/useMediaQuery";
import { spatialModeForPage, type SpatialMode } from "./PrecisionTopRail";
import {
  getPendingRouteChunkCount,
  subscribePendingRouteChunks,
} from "./routeTransitionBus";
import "./route-transition-veil.css";

interface SectionMeta {
  readonly label: string;
  readonly caption: string;
}

const SECTION_META: Record<SpatialMode, SectionMeta> = {
  home: { label: "问策", caption: "灵枢中枢" },
  chart: { label: "排盘", caption: "万象术数" },
  community: { label: "星社", caption: "活盘研习" },
  lidian: { label: "历典", caption: "节气通书" },
  dianji: { label: "典籍", caption: "古籍书房" },
  xuanshi: { label: "玄学史", caption: "中华玄史" },
  profile: { label: "档案", caption: "命盘典藏" },
};

const DEFER_SHOW_MS = 120;
const REDUCED_DEFER_SHOW_MS = 60;
const MIN_VISIBLE_MS = 180;
const REDUCED_VISIBLE_MS = 80;
const EXIT_DURATION_MS = 160;
const REDUCED_EXIT_MS = 80;
const MAX_WAIT_MS = 12_000;

type VeilPhase = "idle" | "active" | "exiting";

export interface RouteTransitionVeilProps {
  page: string;
  isDesktop: boolean;
}

/**
 * Adaptive star-orbit / solar-eclipse buffer layer shown when switching
 * between primary spatial sections (`问策 / 排盘 / 历典 / 典籍 / 玄学史 / 星社 / 档案`).
 *
 * - Warm / already-loaded destinations switch immediately with zero blocking veil.
 * - Only when a lazy route chunk genuinely stays pending past ~120ms does the
 *   veil appear, holding briefly (~180ms) to avoid 1-frame flicker and exiting
 *   cleanly as soon as the destination chunk settles.
 */
export function RouteTransitionVeil({ page, isDesktop }: RouteTransitionVeilProps) {
  const mode = spatialModeForPage(page);
  const reducedMotion = useMediaQuery(REDUCED_MOTION);
  const prevModeRef = useRef<SpatialMode>(mode);
  const tokenRef = useRef(0);
  const lastStatusRef = useRef("");

  const [phase, setPhase] = useState<VeilPhase>("idle");
  const phaseRef = useRef<VeilPhase>("idle");
  phaseRef.current = phase;
  const [targetMode, setTargetMode] = useState<SpatialMode>(mode);
  const [waitingChunk, setWaitingChunk] = useState(false);
  const [statusMessage, setStatusMessage] = useState("");

  useLayoutEffect(() => {
    if (prevModeRef.current === mode) return;
    prevModeRef.current = mode;

    const token = ++tokenRef.current;
    const deferMs = reducedMotion ? REDUCED_DEFER_SHOW_MS : DEFER_SHOW_MS;
    const minVisibleMs = reducedMotion ? REDUCED_VISIBLE_MS : MIN_VISIBLE_MS;
    const exitMs = reducedMotion ? REDUCED_EXIT_MS : EXIT_DURATION_MS;
    const meta = SECTION_META[mode];
    const pendingNow = getPendingRouteChunkCount() > 0;
    const alreadyVisible = phaseRef.current !== "idle";

    setTargetMode(mode);
    setWaitingChunk(pendingNow);
    // 若遮罩正处于展示或退场半途，且新路由也在加载 chunk，直接无缝拉回 active 避免闪断重建
    if (alreadyVisible && pendingNow) {
      setPhase("active");
    } else {
      setPhase("idle");
    }

    let nextAnnouncement = `正在前往${meta.label}`;
    if (nextAnnouncement === lastStatusRef.current) {
      nextAnnouncement += "\u00A0";
    }
    lastStatusRef.current = nextAnnouncement;
    setStatusMessage(nextAnnouncement);

    let shown = alreadyVisible && pendingNow;
    let minVisibleDone = false;
    let settled = false;
    let showTimer: number | undefined;
    let visibleTimer: number | undefined;
    let exitTimer: number | undefined;
    let maxWaitTimer: number | undefined;
    let announceClearTimer: number | undefined;

    const finishExit = () => {
      if (tokenRef.current !== token) return;
      setPhase("idle");
      setWaitingChunk(false);
      setStatusMessage("");
    };

    const beginExit = () => {
      if (settled || tokenRef.current !== token) return;
      settled = true;
      if (showTimer !== undefined) window.clearTimeout(showTimer);
      if (visibleTimer !== undefined) window.clearTimeout(visibleTimer);
      if (maxWaitTimer !== undefined) window.clearTimeout(maxWaitTimer);
      setWaitingChunk(false);
      if (!shown && !alreadyVisible) {
        setPhase("idle");
        announceClearTimer = window.setTimeout(() => {
          if (tokenRef.current === token) setStatusMessage("");
        }, 60);
        return;
      }
      setPhase("exiting");
      exitTimer = window.setTimeout(finishExit, exitMs);
    };

    if (shown) {
      visibleTimer = window.setTimeout(() => {
        minVisibleDone = true;
        if (getPendingRouteChunkCount() === 0) beginExit();
      }, minVisibleMs);
      maxWaitTimer = window.setTimeout(() => {
        beginExit();
      }, MAX_WAIT_MS);
    }

    const revealVeil = () => {
      if (settled || shown || tokenRef.current !== token) return;
      if (getPendingRouteChunkCount() === 0) {
        beginExit();
        return;
      }
      shown = true;
      setWaitingChunk(true);
      setPhase("active");
      visibleTimer = window.setTimeout(() => {
        minVisibleDone = true;
        if (getPendingRouteChunkCount() === 0) beginExit();
      }, minVisibleMs);
      maxWaitTimer = window.setTimeout(() => {
        beginExit();
      }, MAX_WAIT_MS);
    };

    const syncPending = () => {
      if (settled || tokenRef.current !== token) return;
      const pending = getPendingRouteChunkCount();
      setWaitingChunk(pending > 0);
      if (pending > 0) {
        if (!shown && showTimer === undefined) {
          showTimer = window.setTimeout(revealVeil, deferMs);
        }
        return;
      }
      if (showTimer !== undefined) {
        window.clearTimeout(showTimer);
        showTimer = undefined;
      }
      if (!shown) {
        beginExit();
      } else if (minVisibleDone) {
        beginExit();
      }
    };

    const unsubscribe = subscribePendingRouteChunks(() => {
      syncPending();
    });

    if (getPendingRouteChunkCount() > 0) {
      showTimer = window.setTimeout(revealVeil, deferMs);
    }

    const checkFrame = requestAnimationFrame(() => {
      syncPending();
    });

    return () => {
      cancelAnimationFrame(checkFrame);
      if (showTimer !== undefined) window.clearTimeout(showTimer);
      if (visibleTimer !== undefined) window.clearTimeout(visibleTimer);
      if (exitTimer !== undefined) window.clearTimeout(exitTimer);
      if (maxWaitTimer !== undefined) window.clearTimeout(maxWaitTimer);
      if (announceClearTimer !== undefined) window.clearTimeout(announceClearTimer);
      unsubscribe();
    };
  }, [mode, reducedMotion]);

  useEffect(() => {
    return () => {
      tokenRef.current += 1;
    };
  }, []);

  const meta = SECTION_META[targetMode];
  const visible = phase !== "idle";

  return (
    <>
      <div className="xy-sr-only" aria-live="polite" aria-atomic="true" data-route-transition-live>
        {statusMessage}
      </div>

      {visible ? (
        <div
          className="xy-route-veil"
          data-phase={phase}
          data-surface={isDesktop ? "desktop" : "compact"}
          data-waiting-chunk={waitingChunk ? "true" : "false"}
          data-target-mode={targetMode}
          aria-hidden="true"
        >
          <div className="xy-route-progress-track">
            <span key={targetMode} className="xy-route-progress-fill" />
          </div>

          <div className="xy-route-emblem">
            <div className="xy-route-orbit-wrap">
              <svg
                className="xy-route-orbit-svg"
                viewBox="0 0 64 64"
                width="56"
                height="56"
                fill="none"
                aria-hidden="true"
              >
                {/* Outer graduated astrolabe ring */}
                <circle
                  className="xy-route-ring-outer"
                  cx="32"
                  cy="32"
                  r="27"
                  stroke="currentColor"
                  strokeWidth="1"
                  strokeDasharray="2 5"
                />
                {/* Primary celestial arc track */}
                <circle
                  className="xy-route-ring-track"
                  cx="32"
                  cy="32"
                  r="20.5"
                  stroke="currentColor"
                  strokeWidth="1"
                />
                {/* Sweeping luminous orbit arc + star bead */}
                <g className="xy-route-orbit-arm">
                  <path
                    className="xy-route-ring-arc"
                    d="M32 11.5 A20.5 20.5 0 0 1 52.5 32"
                    stroke="currentColor"
                    strokeWidth="1.6"
                    strokeLinecap="round"
                  />
                  <circle className="xy-route-star-bead" cx="52.5" cy="32" r="2.6" fill="currentColor" />
                </g>
                {/* Inner counter-rotating meridian arc */}
                <g className="xy-route-inner-arm">
                  <path
                    className="xy-route-ring-inner"
                    d="M32 45 A13 13 0 0 1 19 32"
                    stroke="currentColor"
                    strokeWidth="1.1"
                    strokeLinecap="round"
                  />
                </g>
                {/* Center solar-eclipse crescent core */}
                <circle className="xy-route-eclipse-halo" cx="32" cy="32" r="6.5" stroke="currentColor" strokeWidth="1.2" />
                <path
                  className="xy-route-eclipse-crescent"
                  d="M34.4 26.2 A6.2 6.2 0 1 0 37.8 34.4 A4.9 4.9 0 1 1 34.4 26.2 Z"
                  fill="currentColor"
                />
              </svg>
            </div>

            <div className="xy-route-copy">
              <span className="xy-route-label">{meta.label}</span>
              <span className="xy-route-caption">{meta.caption}</span>
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
}
