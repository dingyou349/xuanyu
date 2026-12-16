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
  profile: { label: "档案", caption: "命盘典藏" },
};

const MIN_HOLD_MS = 280;
const REDUCED_HOLD_MS = 90;
const EXIT_DURATION_MS = 220;
const REDUCED_EXIT_MS = 100;
const MAX_WAIT_MS = 12_000;

type VeilPhase = "idle" | "active" | "exiting";

export interface RouteTransitionVeilProps {
  page: string;
  isDesktop: boolean;
}

/**
 * Ceremonial star-orbit / solar-eclipse buffer layer shown when switching
 * between the 5 primary spatial sections (`问策 / 排盘 / 星社 / 历典 / 档案`).
 *
 * - Sits strictly below the persistent top rail & floating dock so navigation
 *   stays clickable and rapid tab switching interrupts cleanly.
 * - Holds for a crisp ~280ms ritual beat on warm switches, and automatically
 *   extends if the destination route's lazy `<WorkspaceChunk>` is still loading.
 */
export function RouteTransitionVeil({ page, isDesktop }: RouteTransitionVeilProps) {
  const mode = spatialModeForPage(page);
  const reducedMotion = useMediaQuery(REDUCED_MOTION);
  const prevModeRef = useRef<SpatialMode>(mode);
  const tokenRef = useRef(0);
  const lastStatusRef = useRef("");

  const [phase, setPhase] = useState<VeilPhase>("idle");
  const [targetMode, setTargetMode] = useState<SpatialMode>(mode);
  const [waitingChunk, setWaitingChunk] = useState(false);
  const [statusMessage, setStatusMessage] = useState("");

  useLayoutEffect(() => {
    if (prevModeRef.current === mode) return;
    prevModeRef.current = mode;

    const token = ++tokenRef.current;
    const holdMs = reducedMotion ? REDUCED_HOLD_MS : MIN_HOLD_MS;
    const exitMs = reducedMotion ? REDUCED_EXIT_MS : EXIT_DURATION_MS;
    const meta = SECTION_META[mode];

    setTargetMode(mode);
    setPhase("active");
    setWaitingChunk(getPendingRouteChunkCount() > 0);

    let nextAnnouncement = `正在前往${meta.label}`;
    if (nextAnnouncement === lastStatusRef.current) {
      nextAnnouncement += "\u00A0";
    }
    lastStatusRef.current = nextAnnouncement;
    setStatusMessage(nextAnnouncement);

    let minHoldDone = false;
    let firstFrameChecked = false;
    let exited = false;
    let exitTimer: number | undefined;
    let maxWaitTimer: number | undefined;

    const finishExit = () => {
      if (tokenRef.current !== token) return;
      setPhase("idle");
      setWaitingChunk(false);
      setStatusMessage("");
    };

    const beginExit = () => {
      if (exited || tokenRef.current !== token) return;
      exited = true;
      if (maxWaitTimer !== undefined) window.clearTimeout(maxWaitTimer);
      setWaitingChunk(false);
      setPhase("exiting");
      exitTimer = window.setTimeout(finishExit, exitMs);
    };

    const tryComplete = () => {
      if (exited || tokenRef.current !== token) return;
      const pending = getPendingRouteChunkCount();
      setWaitingChunk(pending > 0);
      if (minHoldDone && firstFrameChecked && pending === 0) {
        beginExit();
      }
    };

    const unsubscribe = subscribePendingRouteChunks(() => {
      tryComplete();
    });

    const checkFrame = requestAnimationFrame(() => {
      firstFrameChecked = true;
      tryComplete();
    });

    const holdTimer = window.setTimeout(() => {
      minHoldDone = true;
      tryComplete();
    }, holdMs);

    maxWaitTimer = window.setTimeout(() => {
      beginExit();
    }, MAX_WAIT_MS);

    return () => {
      cancelAnimationFrame(checkFrame);
      window.clearTimeout(holdTimer);
      if (exitTimer !== undefined) window.clearTimeout(exitTimer);
      if (maxWaitTimer !== undefined) window.clearTimeout(maxWaitTimer);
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
